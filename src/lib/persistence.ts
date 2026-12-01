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

export async function persistProvider(
  p: ProviderConfig,
  apiKey?: string
): Promise<void> {
  if (!isTauri()) {
    // Browser fallback: keep key only in-session (never localStorage)
    if (apiKey) {
      (window as any).__NEOX_KEYS = (window as any).__NEOX_KEYS || {};
      (window as any).__NEOX_KEYS[p.id] = apiKey;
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
    return;
  }
  await provApi.remove(id);
}

export async function resolveApiKey(providerId: string): Promise<string | null> {
  if (isTauri()) {
    return secrets.get(providerId);
  }
  // Browser session only
  return (window as any).__NEOX_KEYS?.[providerId] ?? null;
}

export async function testProviderConnection(
  providerId: string,
  providerType: string,
  baseUrl?: string
) {
  if (!isTauri()) {
    // Limited browser test for Ollama only
    if (providerType === "ollama") {
      try {
        const res = await fetch(
          `${baseUrl || "http://localhost:11434"}/api/tags`
        );
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const body = await res.json();
        const models = (body.models || []).map((m: any) => m.name);
        return {
          ok: true,
          message: `Ollama reachable — ${models.length} model(s)`,
          models,
        };
      } catch (e) {
        return {
          ok: false,
          message: `Cannot reach Ollama: ${e}`,
          models: null,
        };
      }
    }
    return {
      ok: false,
      message:
        "Full connection test requires the desktop app (API keys stay in the OS keyring).",
      models: null,
    };
  }
  return provApi.testConnection(providerId, providerType, baseUrl);
}
