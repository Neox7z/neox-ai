/**
 * Persistence helpers that prefer Tauri SQLite when available,
 * and fall back to the Zustand/localStorage store in browser-only mode.
 */

import {
  isTauri,
  conversations as convApi,
  messages as msgApi,
  providers as provApi,
  secrets,
  type ConversationRow,
  type MessageRow,
  type ProviderRow,
} from "./tauri";
import type { Conversation, Message, ProviderConfig, ModelInfo } from "@/types";

// ---------- Conversations ----------

export async function persistConversation(conv: Conversation): Promise<void> {
  if (!isTauri()) return; // Zustand persist handles browser mode

  const row: ConversationRow = {
    id: conv.id,
    title: conv.title,
    project_id: conv.projectId ?? null,
    model_id: conv.modelId ?? null,
    provider_id: conv.providerId ?? null,
    mode: conv.mode,
    created_at: conv.createdAt,
    updated_at: conv.updatedAt,
    archived: !!conv.archived,
  };
  await convApi.save(row);
}

export async function persistMessage(msg: Message): Promise<void> {
  if (!isTauri()) return;

  const row: MessageRow = {
    id: msg.id,
    conversation_id: msg.conversationId,
    role: msg.role,
    content: msg.content,
    model_id: msg.modelId ?? null,
    provider_id: msg.providerId ?? null,
    agent_id: msg.agentId ?? null,
    tokens_input: msg.tokens?.input ?? null,
    tokens_output: msg.tokens?.output ?? null,
    latency_ms: msg.latencyMs ?? null,
    status: msg.status ?? null,
    created_at: msg.createdAt,
  };
  await msgApi.save(row);
}

export async function loadConversationsFromDb(): Promise<Conversation[]> {
  if (!isTauri()) return [];

  const rows = await convApi.list(100);
  const result: Conversation[] = [];

  for (const r of rows) {
    const msgs = await msgApi.list(r.id);
    result.push({
      id: r.id,
      title: r.title,
      projectId: r.project_id ?? undefined,
      modelId: r.model_id ?? undefined,
      providerId: r.provider_id ?? undefined,
      mode: r.mode as Conversation["mode"],
      messages: msgs.map((m) => ({
        id: m.id,
        conversationId: m.conversation_id,
        role: m.role as Message["role"],
        content: m.content,
        modelId: m.model_id ?? undefined,
        providerId: m.provider_id ?? undefined,
        agentId: m.agent_id ?? undefined,
        tokens:
          m.tokens_input != null || m.tokens_output != null
            ? {
                input: m.tokens_input ?? 0,
                output: m.tokens_output ?? 0,
              }
            : undefined,
        latencyMs: m.latency_ms ?? undefined,
        status: (m.status as Message["status"]) ?? undefined,
        createdAt: m.created_at,
      })),
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      archived: r.archived,
    });
  }
  return result;
}

export async function deleteConversationFromDb(id: string): Promise<void> {
  if (!isTauri()) return;
  await convApi.remove(id);
}

// ---------- Providers ----------

const WEB_KEYS_STORAGE = "neox_web_api_keys_v1";

function readWebKeys(): Record<string, string> {
  try {
    const raw = localStorage.getItem(WEB_KEYS_STORAGE);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, string>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeWebKeys(map: Record<string, string>): void {
  try {
    localStorage.setItem(WEB_KEYS_STORAGE, JSON.stringify(map));
  } catch (e) {
    console.warn("Could not persist API keys to localStorage:", e);
  }
}

/** Hydrate in-memory cache from localStorage (browser / PWA only). */
export function hydrateWebApiKeys(): void {
  if (typeof window === "undefined" || isTauri()) return;
  const map = readWebKeys();
  (window as any).__NEOX_KEYS = { ...((window as any).__NEOX_KEYS || {}), ...map };
}

export async function persistProvider(
  p: ProviderConfig,
  apiKey?: string
): Promise<void> {
  if (!isTauri()) {
    // Browser / PWA: session memory + localStorage (less secure than OS keyring)
    if (apiKey && apiKey.trim()) {
      const key = apiKey.trim();
      (window as any).__NEOX_KEYS = (window as any).__NEOX_KEYS || {};
      (window as any).__NEOX_KEYS[p.id] = key;
      const map = readWebKeys();
      map[p.id] = key;
      writeWebKeys(map);
    }
    return;
  }

  // Store key in OS keyring
  if (apiKey) {
    await secrets.store(p.id, apiKey);
  }

  const row: ProviderRow = {
    id: p.id,
    provider_id: p.providerId,
    name: p.name,
    enabled: p.enabled,
    base_url: p.baseUrl ?? null,
    is_default: !!p.isDefault,
    status: p.status,
    models_json: JSON.stringify(p.models),
    created_at: new Date().toISOString(),
  };
  await provApi.save(row);
}

export async function loadProvidersFromDb(): Promise<ProviderConfig[]> {
  if (!isTauri()) return [];

  const rows = await provApi.list();
  return rows.map((r) => {
    let models: ModelInfo[] = [];
    try {
      models = r.models_json ? JSON.parse(r.models_json) : [];
    } catch {
      models = [];
    }
    return {
      id: r.id,
      providerId: r.provider_id as ProviderConfig["providerId"],
      name: r.name,
      enabled: r.enabled,
      baseUrl: r.base_url ?? undefined,
      isDefault: r.is_default,
      status: r.status as ProviderConfig["status"],
      models,
    };
  });
}

export async function deleteProviderFromDb(id: string): Promise<void> {
  if (!isTauri()) {
    if ((window as any).__NEOX_KEYS) {
      delete (window as any).__NEOX_KEYS[id];
    }
    const map = readWebKeys();
    if (id in map) {
      delete map[id];
      writeWebKeys(map);
    }
    return;
  }
  await provApi.remove(id);
}

export async function resolveApiKey(providerId: string): Promise<string | null> {
  if (isTauri()) {
    return secrets.get(providerId);
  }
  // Memory first, then localStorage (PWA / browser)
  const mem = (window as any).__NEOX_KEYS?.[providerId];
  if (mem) return mem;
  const map = readWebKeys();
  const fromStore = map[providerId];
  if (fromStore) {
    (window as any).__NEOX_KEYS = (window as any).__NEOX_KEYS || {};
    (window as any).__NEOX_KEYS[providerId] = fromStore;
    return fromStore;
  }
  return null;
}

async function testProviderInBrowser(
  configId: string,
  providerType: string,
  baseUrl?: string
): Promise<{ ok: boolean; message: string; models: string[] | null }> {
  const key = await resolveApiKey(configId);

  if (providerType === "ollama") {
    try {
      const res = await fetch(`${baseUrl || "http://localhost:11434"}/api/tags`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = await res.json();
      const models = (body.models || []).map((m: any) => m.name as string);
      return {
        ok: true,
        message: `Ollama reachable — ${models.length} model(s)`,
        models,
      };
    } catch (e) {
      return { ok: false, message: `Cannot reach Ollama: ${e}`, models: null };
    }
  }

  if (!key) {
    return {
      ok: false,
      message: "No hay API Key guardada para este proveedor. Pégala y guarda de nuevo.",
      models: null,
    };
  }

  if (providerType === "google") {
    try {
      // Native listModels — works from browser when the key is valid
      const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`;
      const res = await fetch(url);
      const text = await res.text();
      if (!res.ok) {
        return {
          ok: false,
          message: `Gemini test ${res.status}: ${text.slice(0, 180)}`,
          models: null,
        };
      }
      const body = JSON.parse(text);
      const models = (body.models || [])
        .map((m: any) => String(m.name || "").replace(/^models\//, ""))
        .filter(Boolean)
        .slice(0, 40);
      return {
        ok: true,
        message: `Gemini OK — ${models.length} model(s) visible`,
        models,
      };
    } catch (e) {
      return {
        ok: false,
        message: `Gemini network/CORS error: ${e}`,
        models: null,
      };
    }
  }

  // OpenAI-compatible (OpenRouter, DeepSeek, OpenAI, custom, Groq)
  const defaults: Record<string, string> = {
    openrouter: "https://openrouter.ai/api/v1",
    openai: "https://api.openai.com/v1",
    deepseek: "https://api.deepseek.com/v1",
    groq: "https://api.groq.com/openai/v1",
  };
  let root = (baseUrl || defaults[providerType] || "").replace(/\/+$/, "");
  if (!root) {
    return { ok: false, message: "Falta Base URL para este proveedor.", models: null };
  }
  root = root.replace(/\/chat\/completions$/i, "");
  const url = `${root}/models`;
  try {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${key}`,
    };
    if (providerType === "openrouter") {
      headers["HTTP-Referer"] = "https://neox7z.github.io/neox-ai/";
      headers["X-Title"] = "Neox AI";
    }
    const res = await fetch(url, { headers });
    const text = await res.text();
    if (!res.ok) {
      return {
        ok: false,
        message: `Test ${res.status} ${url}: ${text.slice(0, 180)}`,
        models: null,
      };
    }
    const body = JSON.parse(text);
    const models = (body.data || body.models || [])
      .map((m: any) => m.id || m.name)
      .filter(Boolean)
      .slice(0, 40);
    return {
      ok: true,
      message: `OK — ${models.length || "?"} model(s) from ${root}`,
      models: models.length ? models : null,
    };
  } catch (e) {
    return {
      ok: false,
      message: `Network/CORS error calling ${url}: ${e}`,
      models: null,
    };
  }
}

export async function testProviderConnection(
  providerId: string,
  providerType: string,
  baseUrl?: string
) {
  if (!isTauri()) {
    return testProviderInBrowser(providerId, providerType, baseUrl);
  }
  return provApi.testConnection(providerId, providerType, baseUrl);
}
