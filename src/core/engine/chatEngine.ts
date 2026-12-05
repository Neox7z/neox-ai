import type { Message, ProviderConfig, ExecutionMode } from "@/types";

export interface ChatRequest {
  conversationId: string;
  messages: Message[];
  mode: ExecutionMode;
  modelId?: string;
  providerId?: string;
  providers: ProviderConfig[];
  onStream?: (partial: string) => void;
  customSystemPrompt?: string;
  /** Abort in-flight provider HTTP when the user presses Stop */
  signal?: AbortSignal;
}

/**
 * Core chat engine.
 * In production this talks to the Tauri backend which holds API keys securely
 * and routes through the provider manager.
 * For now we implement a client-side fallback that works when the user has
 * configured a provider with a key stored in the encrypted store.
 */
export async function sendChatMessage(req: ChatRequest): Promise<Message> {
  const { messages, mode, modelId, providerId, providers, onStream } = req;

  // Resolve provider: exact config id, else owner of modelId (never cross-wire keys)
  let provider =
    (providerId
      ? providers.find((p) => p.id === providerId && p.enabled)
      : undefined) ||
    (modelId
      ? providers.find((p) => p.enabled && p.models.some((m) => m.id === modelId))
      : undefined) ||
    providers.find((p) => p.isDefault && p.enabled) ||
    providers.find((p) => p.enabled && p.status === "connected");

  if (!provider) {
    throw new Error(
      "No enabled provider found. Open Settings → Providers and add an API key."
    );
  }

  // Model must belong to this provider (avoids OpenRouter key + wrong model mix)
  const model =
    (modelId ? provider.models.find((m) => m.id === modelId) : undefined) ||
    provider.models[0];

  if (!model) {
    throw new Error(
      `Provider "${provider.name}" has no models configured. Add models in Settings.`
    );
  }

  // Build system prompt according to mode
  const systemPrompt = buildSystemPrompt(mode, req.customSystemPrompt);

  // Call the appropriate provider
  const start = Date.now();
  let content = "";
  let inputTokens = 0;
  let outputTokens = 0;

  try {
    if (provider.providerId === "google") {
      const result = await callGeminiGenerateContent({
        apiKey: await resolveApiKey(provider),
        model: model.id,
        system: systemPrompt,
        messages: messages.map((m) => ({
          role: m.role === "assistant" ? "model" : "user",
          content: m.content,
        })),
        onStream,
        signal: req.signal,
      });
      content = result.content;
      inputTokens = result.inputTokens;
      outputTokens = result.outputTokens;
    } else if (
      provider.providerId === "openai" ||
      provider.providerId === "openrouter" ||
      provider.providerId === "groq" ||
      provider.providerId === "deepseek" ||
      provider.providerId === "custom"
    ) {
      const result = await callOpenAICompatible({
        baseUrl: (provider.baseUrl || getDefaultBaseUrl(provider.providerId)).replace(/\/+$/, ""),
        apiKey: await resolveApiKey(provider),
        model: model.id,
        providerType: provider.providerId,
        messages: [
          { role: "system", content: systemPrompt },
          ...messages.map((m) => ({
            role: m.role === "assistant" ? "assistant" : "user",
            content: m.content,
          })),
        ],
        stream: !!req.onStream,
        onStream,
        signal: req.signal,
      });
      content = result.content;
      inputTokens = result.inputTokens;
      outputTokens = result.outputTokens;
    } else if (provider.providerId === "anthropic") {
      const result = await callAnthropic({
        apiKey: await resolveApiKey(provider),
        model: model.id,
        system: systemPrompt,
        messages: messages.map((m) => ({
          role: m.role === "assistant" ? "assistant" : "user",
          content: m.content,
        })),
        stream: !!req.onStream,
        onStream,
        signal: req.signal,
      });
      content = result.content;
      inputTokens = result.inputTokens;
      outputTokens = result.outputTokens;
    } else if (provider.providerId === "ollama") {
      const result = await callOllama({
        baseUrl: provider.baseUrl || "http://localhost:11434",
        model: model.id,
        messages: [
          { role: "system", content: systemPrompt },
          ...messages.map((m) => ({ role: m.role, content: m.content })),
        ],
        onStream,
        signal: req.signal,
    });
      content = result.content;
    } else {
      throw new Error(`Provider type "${provider.providerId}" is not yet implemented in the client engine.`);
    }
  } catch (err) {
    throw err;
  }

  return {
    id: crypto.randomUUID(),
    conversationId: req.conversationId,
    role: "assistant",
    content,
    modelId: model.id,
    providerId: provider.id,
    tokens: { input: inputTokens, output: outputTokens },
    latencyMs: Date.now() - start,
    createdAt: new Date().toISOString(),
    status: "complete",
  };
}

function buildSystemPrompt(mode: ExecutionMode, customInstructions?: string): string {
  const base = `You are Neox AI, a powerful AI agent workstation assistant.
Be precise, helpful and honest. Prefer structured answers when appropriate.
Never invent tool results or claim to have executed actions you did not.`;

  const modePrompts: Record<ExecutionMode, string> = {
    fast: "Respond concisely and quickly. Prefer short answers.",
    balanced: "Balance depth and brevity. Be clear and useful.",
    reasoning: "Think step by step. Show your reasoning before the final answer.",
    coding: "Focus on correct, idiomatic code. Explain only non-obvious parts.",
    research: "Gather and synthesize information carefully. State confidence and sources when possible.",
    "multi-agent": "You may plan and describe how specialized agents would collaborate. Be explicit about roles.",
    local: "You are running in local-model mode. Keep responses efficient.",
    custom: "Follow the user's custom instructions carefully.",
  };

  const parts = [base, `Mode: ${mode}`, modePrompts[mode] || modePrompts.balanced];
  const extra = customInstructions?.trim();
  if (extra) {
    parts.push("User system instructions:\n" + extra);
  }
  return parts.join("\n\n");
}

function getDefaultBaseUrl(providerId: string): string {
  switch (providerId) {
    case "openai":
    case "custom":
      return "https://api.openai.com/v1";
    case "openrouter":
      return "https://openrouter.ai/api/v1";
    case "groq":
      return "https://api.groq.com/openai/v1";
    case "deepseek":
      return "https://api.deepseek.com/v1";
    case "google":
      // Gemini OpenAI-compatible surface
      return "https://generativelanguage.googleapis.com/v1beta/openai";
    default:
      throw new Error(
        `No default base URL for provider type "${providerId}". Set Base URL in Settings → Providers.`
      );
  }
}

async function resolveApiKey(provider: ProviderConfig): Promise<string> {
  const { resolveApiKey: resolve } = await import("@/lib/persistence");
  const key = await resolve(provider.id);
  if (!key || !String(key).trim()) {
    throw new Error(
      "No hay API Key configurada para este proveedor. Ve a Ajustes para agregarla."
    );
  }
  // Strip common paste mistakes (quotes, Bearer prefix, whitespace)
  let cleaned = String(key).trim().replace(/^["']|["']$/g, "");
  if (/^bearer\s+/i.test(cleaned)) {
    cleaned = cleaned.replace(/^bearer\s+/i, "").trim();
  }
  return cleaned;
}

interface OpenAICompatibleResult {
  content: string;
  inputTokens: number;
  outputTokens: number;
}

/** Build .../chat/completions once — no double /v1 or duplicate path. */
function resolveChatCompletionsUrl(baseUrl: string, providerType?: string): string {
  // Canonical OpenRouter endpoint — avoid user typos / double /v1
  if (providerType === "openrouter") {
    return "https://openrouter.ai/api/v1/chat/completions";
  }
  let u = baseUrl.trim().replace(/\/+$/, "");
  u = u.replace(/\/v1\/v1$/i, "/v1");
  // Strip trailing /chat/completions then re-append once
  u = u.replace(/\/chat\/completions$/i, "");
  u = u.replace(/\/+$/, "");
  if (!u) u = baseUrl.trim();
  return `${u}/chat/completions`;
}

function keyPreview(apiKey: string): string {
  if (apiKey.length <= 8) return `(short len=${apiKey.length})`;
  return `${apiKey.slice(0, 4)}…${apiKey.slice(-4)} (len=${apiKey.length})`;
}

/** Gemini: try OpenAI-compatible endpoint, then native generateContent (browser CORS OK). */
async function callGeminiGenerateContent(opts: {
  apiKey: string;
  model: string;
  system: string;
  messages: { role: string; content: string }[];
  onStream?: (p: string) => void;
  signal?: AbortSignal;
}): Promise<OpenAICompatibleResult> {
  let model = opts.model.trim();
  if (model.startsWith("models/")) model = model.slice(7);

  const openaiMessages = [
    ...(opts.system?.trim()
      ? [{ role: "system", content: opts.system }]
      : []),
    ...opts.messages.map((m) => ({
      role: m.role === "model" ? "assistant" : m.role === "assistant" ? "assistant" : "user",
      content: m.content,
    })),
  ];

  // 1) OpenAI-compatible surface (Bearer + x-goog-api-key)
  const openaiUrl =
    "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions";
  console.error("[neox/chat] Gemini OpenAI-compat", {
    url: openaiUrl,
    model,
    keyPreview: keyPreview(opts.apiKey),
  });
  try {
    const res = await fetch(openaiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${opts.apiKey}`,
        "x-goog-api-key": opts.apiKey,
      },
      body: JSON.stringify({
        model,
        messages: openaiMessages,
        max_tokens: 2048,
        stream: false,
      }),
      signal: opts.signal,
    });
    const text = await res.text();
    if (res.ok) {
      const json = JSON.parse(text);
      const content = json?.choices?.[0]?.message?.content || "";
      opts.onStream?.(content);
      return {
        content,
        inputTokens: json?.usage?.prompt_tokens || 0,
        outputTokens: json?.usage?.completion_tokens || 0,
      };
    }
    console.error("[neox/chat] Gemini OpenAI-compat fail", res.status, text.slice(0, 200));
  } catch (e) {
    if (opts.signal?.aborted || (e instanceof DOMException && e.name === "AbortError")) {
      throw new Error("Generación cancelada.");
    }
    console.error("[neox/chat] Gemini OpenAI-compat network", e);
  }

  // 2) Native generateContent (query key + header)
  const nativeUrl =
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent` +
    `?key=${encodeURIComponent(opts.apiKey)}`;
  console.error("[neox/chat] Gemini generateContent", {
    url: nativeUrl.replace(opts.apiKey, keyPreview(opts.apiKey)),
    model,
    keyPreview: keyPreview(opts.apiKey),
  });

  const contents = opts.messages
    .filter((m) => m.content?.trim())
    .map((m) => ({
      role: m.role === "model" || m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    }));

  const body: Record<string, unknown> = {
    contents: contents.length
      ? contents
      : [{ role: "user", parts: [{ text: "Hello" }] }],
    generationConfig: { maxOutputTokens: 2048 },
  };
  if (opts.system?.trim()) {
    body.systemInstruction = { parts: [{ text: opts.system }] };
  }

  let res: Response;
  try {
    res = await fetch(nativeUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": opts.apiKey,
      },
      body: JSON.stringify(body),
      signal: opts.signal,
    });
  } catch (e) {
    if (opts.signal?.aborted || (e instanceof DOMException && e.name === "AbortError")) {
      throw new Error("Generación cancelada.");
    }
    throw new Error(
      "No se pudo conectar con Gemini (red o CORS). Comprueba la API Key y la conexión."
    );
  }

  const text = await res.text();
  if (!res.ok) {
    console.error("[neox/chat] Gemini native HTTP", res.status, text.slice(0, 300));
    if (res.status === 400 || res.status === 401 || res.status === 403) {
      throw new Error(
        "Gemini rechazó la API Key o el modelo. Crea una clave en Google AI Studio (AIza…), sin restricciones de HTTP referrer, y elige un modelo tipo gemini-2.0-flash."
      );
    }
    throw new Error(`Gemini error ${res.status}: ${text.slice(0, 300)}`);
  }

  const json = JSON.parse(text);
  const content =
    json?.candidates?.[0]?.content?.parts?.map((p: any) => p.text || "").join("") ||
    "";
  opts.onStream?.(content);
  return {
    content,
    inputTokens: json?.usageMetadata?.promptTokenCount || 0,
    outputTokens: json?.usageMetadata?.candidatesTokenCount || 0,
  };
}

async function callOpenAICompatible(opts: {
  baseUrl: string;
  apiKey: string;
  model: string;
  providerType?: string;
  messages: { role: string; content: string }[];
  stream: boolean;
  onStream?: (p: string) => void;
  signal?: AbortSignal;
}): Promise<OpenAICompatibleResult> {
  const url = resolveChatCompletionsUrl(opts.baseUrl, opts.providerType);
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${opts.apiKey}`,
  };
  if (opts.providerType === "openrouter") {
    headers["HTTP-Referer"] = "https://neox7z.github.io/neox-ai/";
    headers["X-Title"] = "Neox AI";
  }

  console.error("[neox/chat] OpenAI-compatible request", {
    providerType: opts.providerType || "unknown",
    url,
    model: opts.model,
    authorization: "Bearer <redacted>",
    keyPreview: keyPreview(opts.apiKey),
  });

  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model: opts.model,
        messages: opts.messages,
        stream: opts.stream,
        max_tokens: 2048,
      }),
      signal: opts.signal,
    });
  } catch (e) {
    if (opts.signal?.aborted || (e instanceof DOMException && e.name === "AbortError")) {
      throw new Error("Generación cancelada.");
    }
    const msg = e instanceof Error ? e.message : String(e);
    if (/load failed|failed to fetch|networkerror|network request failed/i.test(msg)) {
      throw new Error(
        "No se pudo conectar con el proveedor (red o CORS). Comprueba la Base URL, la API Key en Ajustes y tu conexión."
      );
    }
    throw e instanceof Error ? e : new Error(msg);
  }

  if (!res.ok) {
    const text = await res.text();
    console.debug("[neox/chat] provider error", res.status, text.slice(0, 200));
    if (res.status === 401 || res.status === 403) {
      throw new Error(
        "No hay API Key configurada para este proveedor o la clave es inválida. Ve a Ajustes para agregarla."
      );
    }
    if (res.status === 400 && /api key|auth|invalid.?argument|INVALID_ARGUMENT/i.test(text)) {
      throw new Error(
        "Gemini rechazó la API Key (400). En Ajustes → Providers pega una clave de Google AI Studio (AIza…) en el proveedor Google, sin comillas ni prefijo Bearer."
      );
    }
    if (res.status === 404) {
      throw new Error(
        `URL no encontrada (404): ${url}. En Ajustes la Base URL debe ser la raíz (ej. https://openrouter.ai/api/v1), sin /chat/completions duplicado.`
      );
    }
    throw new Error(`Provider error ${res.status}: ${text.slice(0, 300)}`);
  }

  if (opts.stream && res.body) {
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let full = "";
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) continue;
        const data = trimmed.slice(5).trim();
        if (data === "[DONE]") continue;
        try {
          const parsed = JSON.parse(data);
          const delta = parsed.choices?.[0]?.delta?.content;
          if (delta) {
            full += delta;
            opts.onStream?.(full);
          }
        } catch {
          // ignore parse errors on partial chunks
        }
      }
    }
    return { content: full, inputTokens: 0, outputTokens: 0 };
  }

  const json = await res.json();
  return {
    content: json.choices?.[0]?.message?.content || "",
    inputTokens: json.usage?.prompt_tokens || 0,
    outputTokens: json.usage?.completion_tokens || 0,
  };
}

async function callAnthropic(opts: {
  apiKey: string;
  model: string;
  system: string;
  messages: { role: string; content: string }[];
  stream: boolean;
  onStream?: (p: string) => void;
  signal?: AbortSignal;
}): Promise<OpenAICompatibleResult> {
  let res: Response;
  try {
    res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": opts.apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: opts.model,
        system: opts.system,
        messages: opts.messages,
        max_tokens: 2048,
        stream: opts.stream,
      }),
      signal: opts.signal,
    });
  } catch (e) {
    if (opts.signal?.aborted || (e instanceof DOMException && e.name === "AbortError")) {
      throw new Error("Generación cancelada.");
    }
    throw e;
  }

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Anthropic error ${res.status}: ${text.slice(0, 300)}`);
  }

  if (opts.stream && res.body) {
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let full = "";
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) continue;
        const data = trimmed.slice(5).trim();
        try {
          const parsed = JSON.parse(data);
          if (parsed.type === "content_block_delta" && parsed.delta?.text) {
            full += parsed.delta.text;
            opts.onStream?.(full);
          }
        } catch {
          // ignore
        }
      }
    }
    return { content: full, inputTokens: 0, outputTokens: 0 };
  }

  const json = await res.json();
  const content = json.content?.[0]?.text || "";
  return {
    content,
    inputTokens: json.usage?.input_tokens || 0,
    outputTokens: json.usage?.output_tokens || 0,
  };
}

async function callOllama(opts: {
  baseUrl: string;
  model: string;
  messages: { role: string; content: string }[];
  onStream?: (p: string) => void;
  signal?: AbortSignal;
}): Promise<{ content: string }> {
  let res: Response;
  try {
    res = await fetch(`${opts.baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: opts.model,
        messages: opts.messages,
        stream: !!opts.onStream,
      }),
      signal: opts.signal,
    });
  } catch (e) {
    if (opts.signal?.aborted || (e instanceof DOMException && e.name === "AbortError")) {
      throw new Error("Generación cancelada.");
    }
    throw e;
  }

  if (!res.ok) {
    throw new Error(`Ollama error ${res.status}: is the server running?`);
  }

  if (opts.onStream && res.body) {
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let full = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = decoder.decode(value);
      for (const line of chunk.split("\n").filter(Boolean)) {
        try {
          const parsed = JSON.parse(line);
          if (parsed.message?.content) {
            full += parsed.message.content;
            opts.onStream(full);
          }
        } catch {
          // ignore
        }
      }
    }
    return { content: full };
  }

  const json = await res.json();
  return { content: json.message?.content || "" };
}
