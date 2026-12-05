import { useState } from "react";
import { Plus, Trash2, CheckCircle2, XCircle, Loader2, Eye, EyeOff } from "lucide-react";
import { useAppStore } from "@/stores/appStore";
import { isTauri } from "@/lib/tauri";
import type { ProviderConfig, ProviderId, ModelInfo } from "@/types";
import { v4 as uuid } from "uuid";

const PROVIDER_PRESETS: {
  id: ProviderId;
  name: string;
  baseUrl?: string;
  defaultModels: ModelInfo[];
}[] = [
  {
    id: "openai",
    name: "OpenAI",
    baseUrl: "https://api.openai.com/v1",
    defaultModels: [
      { id: "gpt-4o", name: "GPT-4o", providerId: "openai", capabilities: ["chat", "vision", "tools", "streaming"], contextWindow: 128000 },
      { id: "gpt-4o-mini", name: "GPT-4o mini", providerId: "openai", capabilities: ["chat", "vision", "tools", "streaming"], contextWindow: 128000 },
      { id: "o1", name: "o1", providerId: "openai", capabilities: ["chat", "reasoning"], contextWindow: 200000 },
    ],
  },
  {
    id: "anthropic",
    name: "Anthropic",
    defaultModels: [
      { id: "claude-sonnet-4-20250514", name: "Claude Sonnet 4", providerId: "anthropic", capabilities: ["chat", "vision", "tools", "streaming"], contextWindow: 200000 },
      { id: "claude-opus-4-20250514", name: "Claude Opus 4", providerId: "anthropic", capabilities: ["chat", "vision", "tools", "streaming", "reasoning"], contextWindow: 200000 },
    ],
  },
  {
    id: "deepseek",
    name: "DeepSeek",
    baseUrl: "https://api.deepseek.com/v1",
    defaultModels: [
      { id: "deepseek-chat", name: "DeepSeek Chat", providerId: "deepseek", capabilities: ["chat", "tools", "streaming"], contextWindow: 64000 },
      { id: "deepseek-reasoner", name: "DeepSeek Reasoner", providerId: "deepseek", capabilities: ["chat", "reasoning", "streaming"], contextWindow: 64000 },
    ],
  },
  {
    id: "google",
    name: "Google Gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    defaultModels: [
      { id: "gemini-2.0-flash", name: "Gemini 2.0 Flash", providerId: "google", capabilities: ["chat", "vision", "tools", "streaming"], contextWindow: 1000000 },
      { id: "gemini-2.5-pro", name: "Gemini 2.5 Pro", providerId: "google", capabilities: ["chat", "vision", "tools", "streaming", "reasoning"], contextWindow: 1000000 },
    ],
  },
  {
    id: "openrouter",
    name: "OpenRouter",
    baseUrl: "https://openrouter.ai/api/v1",
    defaultModels: [
      { id: "openai/gpt-4o", name: "GPT-4o (via OR)", providerId: "openrouter", capabilities: ["chat", "vision", "tools", "streaming"] },
      { id: "anthropic/claude-sonnet-4", name: "Claude Sonnet 4 (via OR)", providerId: "openrouter", capabilities: ["chat", "tools", "streaming"] },
    ],
  },
  {
    id: "groq",
    name: "Groq",
    baseUrl: "https://api.groq.com/openai/v1",
    defaultModels: [
      { id: "llama-3.3-70b-versatile", name: "Llama 3.3 70B", providerId: "groq", capabilities: ["chat", "tools", "streaming"] },
      { id: "mixtral-8x7b-32768", name: "Mixtral 8x7B", providerId: "groq", capabilities: ["chat", "streaming"] },
    ],
  },
  {
    id: "ollama",
    name: "Ollama (Local)",
    baseUrl: "http://localhost:11434",
    defaultModels: [
      { id: "llama3.2", name: "Llama 3.2", providerId: "ollama", capabilities: ["chat", "streaming"], isLocal: true },
      { id: "qwen2.5-coder", name: "Qwen2.5 Coder", providerId: "ollama", capabilities: ["chat", "coding", "streaming"], isLocal: true },
    ],
  },
  {
    id: "custom",
    name: "Custom (OpenAI-compatible)",
    baseUrl: "https://api.openai.com/v1",
    defaultModels: [
      { id: "default", name: "Default model", providerId: "custom", capabilities: ["chat", "tools", "streaming"] },
    ],
  },
];

export function ProvidersPanel() {
  const providers = useAppStore((s) => s.providers);
  const upsertProvider = useAppStore((s) => s.upsertProvider);
  const removeProvider = useAppStore((s) => s.removeProvider);
  const updateSettings = useAppStore((s) => s.updateSettings);

  const [showAdd, setShowAdd] = useState(false);
  const [selectedPreset, setSelectedPreset] = useState<ProviderId>("openai");
  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [customBaseUrl, setCustomBaseUrl] = useState("");
  const [customModelId, setCustomModelId] = useState("");
  const [testingId, setTestingId] = useState<string | null>(null);

  const handleAdd = () => {
    const preset = PROVIDER_PRESETS.find((p) => p.id === selectedPreset)!;
    const id = uuid();

    const extraModel = customModelId.trim();
    let models = [...preset.defaultModels];
    if (extraModel && !models.some((m) => m.id === extraModel)) {
      models = [
        {
          id: extraModel,
          name: extraModel,
          providerId: preset.id,
          capabilities: ["chat", "streaming"],
        },
        ...models,
      ];
    }

    const config: ProviderConfig = {
      id,
      providerId: preset.id,
      name: preset.name,
      enabled: true,
      baseUrl: customBaseUrl || preset.baseUrl,
      models,
      status: apiKey.trim() || preset.id === "ollama" ? "connected" : "unknown",
      isDefault: providers.length === 0,
    };

    // Persist metadata + API key (key goes to OS keyring in Tauri, session-only in browser)
    import("@/lib/persistence").then(({ persistProvider }) => {
      persistProvider(config, apiKey.trim() || undefined).catch((e) =>
        console.error("Failed to persist provider:", e)
      );
    });

    upsertProvider(config);
    if (providers.length === 0) {
      updateSettings({
        defaultProviderId: id,
        defaultModelId: extraModel || preset.defaultModels[0]?.id,
      });
    }

    setApiKey("");
    setCustomBaseUrl("");
    setCustomModelId("");
    setShowAdd(false);
  };

  const handleTest = async (p: ProviderConfig) => {
    setTestingId(p.id);
    try {
      const { testProviderConnection } = await import("@/lib/persistence");
      const result = await testProviderConnection(
        p.id,
        p.providerId,
        p.baseUrl
      );
      if (result.ok) {
        const updated = {
          ...p,
          status: "connected" as const,
          lastChecked: new Date().toISOString(),
          errorMessage: undefined,
        };
        // Optionally refresh model list from the test result
        if (result.models && result.models.length > 0 && p.models.length === 0) {
          updated.models = result.models.map((id: string) => ({
            id,
            name: id,
            providerId: p.providerId,
            capabilities: ["chat", "streaming"] as const,
          }));
        }
        upsertProvider(updated);
        const { persistProvider } = await import("@/lib/persistence");
        await persistProvider(updated);
      } else {
        upsertProvider({
          ...p,
          status: "error",
          errorMessage: result.message,
          lastChecked: new Date().toISOString(),
        });
      }
    } catch (err) {
      upsertProvider({
        ...p,
        status: "error",
        errorMessage: err instanceof Error ? err.message : "Connection failed",
        lastChecked: new Date().toISOString(),
      });
    } finally {
      setTestingId(null);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-base font-medium">Providers & Models</h2>
          <p className="mt-1 text-sm text-surface-400">
            Add multiple AI providers at once (DeepSeek, OpenRouter, Ollama, custom). Switch models per chat.
            Desktop uses the OS keyring; the web/PWA version stores keys in this browser.
          </p>
          {!isTauri() && (
            <p className="mt-2 flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-xs text-amber-200">
              <span aria-hidden>⚠</span>
              Modo Web: Las claves se guardan localmente. El botón Test verifica la API desde el navegador (Gemini / OpenRouter / Ollama).
            </p>
          )}
        </div>
        <button onClick={() => setShowAdd(true)} className="neox-btn-primary shrink-0">
          <Plus className="h-4 w-4" />
          Add
        </button>
      </div>

      {/* List */}
      <div className="space-y-3">
        {providers.length === 0 && (
          <div className="neox-card p-6 text-center text-sm text-surface-400">
            No providers configured yet. Add OpenAI, Anthropic, DeepSeek, Ollama, etc.
          </div>
        )}
        {providers.map((p) => (
          <div key={p.id} className="neox-card flex items-center gap-4 p-4">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-medium">{p.name}</span>
                {p.isDefault && (
                  <span className="rounded bg-neox-600/20 px-1.5 py-0.5 text-[10px] text-neox-300">
                    Default
                  </span>
                )}
                {p.status === "connected" && (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                )}
                {p.status === "error" && (
                  <XCircle className="h-3.5 w-3.5 text-red-400" />
                )}
              </div>
              <div className="mt-0.5 truncate text-xs text-surface-500">
                {p.models.length} models · {p.baseUrl || p.providerId}
              </div>
              {p.errorMessage && (
                <div className="mt-1 text-xs text-red-400">{p.errorMessage}</div>
              )}
            </div>
            <button
              onClick={() => handleTest(p)}
              disabled={testingId === p.id}
              className="neox-btn-ghost text-xs"
            >
              {testingId === p.id ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                "Test"
              )}
            </button>
            <button
              onClick={() => {
                removeProvider(p.id);
                import("@/lib/persistence").then(({ deleteProviderFromDb }) =>
                  deleteProviderFromDb(p.id).catch(console.error)
                );
              }}
              className="neox-btn-ghost p-2 text-red-400 hover:text-red-300"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>

      {/* Add modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="neox-card w-full max-w-md p-6">
            <h3 className="text-base font-semibold">Add Provider</h3>
            <div className="mt-4 space-y-4">
              <div>
                <label className="mb-1.5 block text-sm text-surface-300">Provider</label>
                <select
                  value={selectedPreset}
                  onChange={(e) => setSelectedPreset(e.target.value as ProviderId)}
                  className="neox-input"
                >
                  {PROVIDER_PRESETS.map((pr) => (
                    <option key={pr.id} value={pr.id}>
                      {pr.name}
                    </option>
                  ))}
                </select>
              </div>
              {selectedPreset !== "ollama" && (
                <div>
                  <label className="mb-1.5 block text-sm text-surface-300">API Key</label>
                  <div className="relative">
                    <input
                      type={showKey ? "text" : "password"}
                      value={apiKey}
                      onChange={(e) => setApiKey(e.target.value)}
                      placeholder="sk-..."
                      className="neox-input pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowKey(!showKey)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-surface-500"
                    >
                      {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              )}
              <div>
                <label className="mb-1.5 block text-sm text-surface-300">
                  Base URL (optional)
                </label>
                <input
                  value={customBaseUrl}
                  onChange={(e) => setCustomBaseUrl(e.target.value)}
                  placeholder={PROVIDER_PRESETS.find((p) => p.id === selectedPreset)?.baseUrl}
                  className="neox-input"
                />
                <label className="mt-3 block text-xs text-surface-400">Model ID (opcional)</label>
                <input
                  className="neox-input mt-1 font-mono text-xs"
                  placeholder="ej. meta-llama/llama-3.3-70b-instruct:free"
                  value={customModelId}
                  onChange={(e) => setCustomModelId(e.target.value)}
                />

              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button onClick={() => setShowAdd(false)} className="neox-btn-ghost">
                Cancel
              </button>
              <button onClick={handleAdd} className="neox-btn-primary">
                Add Provider
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
