/**
 * Thin wrapper around Tauri invoke.
 * Falls back gracefully when running in a plain browser (vite only).
 */

export function isTauri(): boolean {
  return typeof window !== "undefined" && !!(window as any).__TAURI_INTERNALS__;
}

async function invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  if (!isTauri()) {
    throw new Error(
      `Tauri command "${cmd}" is only available inside the desktop/mobile app. ` +
        `Run with: npm run tauri dev`
    );
  }
  const { invoke: tauriInvoke } = await import("@tauri-apps/api/core");
  return tauriInvoke<T>(cmd, args);
}

// ---------- Types matching Rust rows ----------

export interface ConversationRow {
  id: string;
  title: string;
  project_id: string | null;
  model_id: string | null;
  provider_id: string | null;
  mode: string;
  created_at: string;
  updated_at: string;
  archived: boolean;
}

export interface MessageRow {
  id: string;
  conversation_id: string;
  role: string;
  content: string;
  model_id: string | null;
  provider_id: string | null;
  agent_id: string | null;
  tokens_input: number | null;
  tokens_output: number | null;
  latency_ms: number | null;
  status: string | null;
  created_at: string;
}

export interface ProviderRow {
  id: string;
  provider_id: string;
  name: string;
  enabled: boolean;
  base_url: string | null;
  is_default: boolean;
  status: string;
  models_json: string | null;
  created_at: string;
}

export interface ConnectionTestResult {
  ok: boolean;
  message: string;
  models: string[] | null;
}

export interface MemoryRow {
  id: string;
  type: string;
  project_id: string | null;
  conversation_id: string | null;
  key: string | null;
  content: string;
  metadata_json: string | null;
  created_at: string;
  updated_at: string;
}

// ---------- Secrets ----------

export const secrets = {
  store: (key: string, value: string) =>
    invoke<void>("store_secret", { key, value }),
  get: (key: string) => invoke<string | null>("get_secret", { key }),
  remove: (key: string) => invoke<void>("delete_secret", { key }),
  has: (key: string) => invoke<boolean>("has_secret", { key }),
};

// ---------- Conversations ----------

export const conversations = {
  list: (limit = 100) =>
    invoke<ConversationRow[]>("list_conversations", { limit }),
  get: (id: string) =>
    invoke<ConversationRow | null>("get_conversation", { id }),
  save: (conv: ConversationRow) =>
    invoke<void>("save_conversation", { conv }),
  remove: (id: string) =>
    invoke<void>("delete_conversation", { id }),
  saveFull: (conversation: ConversationRow, messages: MessageRow[]) =>
    invoke<void>("save_conversation_full", {
      payload: { conversation, messages },
    }),
};

// ---------- Messages ----------

export const messages = {
  list: (conversationId: string) =>
    invoke<MessageRow[]>("list_messages", { conversationId }),
  save: (message: MessageRow) =>
    invoke<void>("save_message", { message }),
};

// ---------- Providers ----------

export const providers = {
  list: () => invoke<ProviderRow[]>("list_providers"),
  save: (provider: ProviderRow) =>
    invoke<void>("save_provider", { provider }),
  remove: (id: string) =>
    invoke<void>("delete_provider", { id }),
  testConnection: (
    providerId: string,
    providerType: string,
    baseUrl?: string
  ) =>
    invoke<ConnectionTestResult>("test_provider_connection", {
      providerId,
      providerType,
      baseUrl: baseUrl ?? null,
    }),
};

// ---------- Settings ----------

export const settingsApi = {
  get: (key: string) => invoke<string | null>("get_setting", { key }),
  set: (key: string, value: string) =>
    invoke<void>("set_setting", { key, value }),
};

// ---------- Memory ----------

export const memoryApi = {
  list: (opts?: {
    memType?: string;
    projectId?: string;
    limit?: number;
  }) =>
    invoke<MemoryRow[]>("list_memory", {
      memType: opts?.memType ?? null,
      projectId: opts?.projectId ?? null,
      limit: opts?.limit ?? 50,
    }),
  save: (entry: MemoryRow) => invoke<void>("save_memory", { entry }),
  remove: (id: string) => invoke<void>("delete_memory", { id }),
};

// ---------- Misc ----------

export const system = {
  greet: (name: string) => invoke<string>("greet", { name }),
  dbPath: () => invoke<string>("get_db_path"),
};


// ---------- Terminal ----------
export const terminalApi = {
  run: (request: Record<string, unknown>) =>
    invoke<unknown>("run_terminal", { request }),
  cancel: (processId: string) =>
    invoke<boolean>("cancel_terminal", { processId }),
  list: () => invoke<unknown[]>("list_terminal_processes"),
};
