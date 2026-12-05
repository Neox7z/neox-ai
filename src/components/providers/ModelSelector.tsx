import { useState, useEffect } from "react";
import { useAppStore } from "@/stores/appStore";
import { ChevronDown } from "lucide-react";

interface ModelSelectorProps {
  conversationId?: string;
  currentModelId?: string;
  currentProviderId?: string;
}

export function ModelSelector({
  conversationId,
  currentModelId,
  currentProviderId,
}: ModelSelectorProps) {
  const providers = useAppStore((s) => s.providers);
  const updateConversation = useAppStore((s) => s.updateConversation);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const upsertProvider = useAppStore((s) => s.upsertProvider);
  const settings = useAppStore((s) => s.settings);

  const enabledProviders = providers.filter((p) => p.enabled);
  const allModels = enabledProviders.flatMap((p) =>
    p.models.map((m) => ({
      ...m,
      providerName: p.name,
      providerConfigId: p.id,
    }))
  );

  const selected =
    allModels.find(
      (m) => m.providerConfigId === currentProviderId && m.id === currentModelId
    ) ||
    allModels.find(
      (m) =>
        m.providerConfigId === settings.defaultProviderId &&
        m.id === currentModelId
    ) ||
    allModels.find((m) => m.id === currentModelId) ||
    allModels.find((m) => m.id === settings.defaultModelId) ||
    allModels[0];

  const activeProviderId =
    currentProviderId || selected?.providerConfigId || settings.defaultProviderId;
  const activeProvider = enabledProviders.find((p) => p.id === activeProviderId);

  const [customModel, setCustomModel] = useState(currentModelId || "");

  useEffect(() => {
    setCustomModel(currentModelId || selected?.id || "");
  }, [currentModelId, selected?.id]);

  const applyModel = (providerConfigId: string, modelId: string) => {
    if (!providerConfigId || !modelId) return;
    updateSettings({
      defaultProviderId: providerConfigId,
      defaultModelId: modelId,
    });
    if (conversationId) {
      updateConversation(conversationId, {
        providerId: providerConfigId,
        modelId,
      });
    }
  };

  const handleSelectChange = (value: string) => {
    const [providerConfigId, modelId] = value.split("::");
    if (!providerConfigId || !modelId) return;
    setCustomModel(modelId);
    applyModel(providerConfigId, modelId);
  };

  const handleCustomApply = () => {
    const modelId = customModel.trim();
    if (!modelId || !activeProvider) return;

    // Ensure the model exists on the provider list so it stays selectable
    if (!activeProvider.models.some((m) => m.id === modelId)) {
      upsertProvider({
        ...activeProvider,
        models: [
          {
            id: modelId,
            name: modelId,
            providerId: activeProvider.providerId,
            capabilities: ["chat", "streaming"],
          },
          ...activeProvider.models,
        ],
      });
    }
    applyModel(activeProvider.id, modelId);
  };

  if (enabledProviders.length === 0) {
    return (
      <span className="rounded-lg border border-surface-700 px-2 py-1 text-xs text-surface-500">
        No models
      </span>
    );
  }

  const allowCustom =
    !activeProvider ||
    activeProvider.providerId === "openrouter" ||
    activeProvider.providerId === "custom" ||
    activeProvider.providerId === "ollama" ||
    activeProvider.providerId === "openai" ||
    activeProvider.providerId === "google";

  return (
    <div className="flex flex-col items-end gap-1 sm:flex-row sm:items-center">
      <div className="relative">
        <select
          value={
            selected
              ? `${selected.providerConfigId}::${selected.id}`
              : activeProvider
                ? `${activeProvider.id}::`
                : ""
          }
          onChange={(e) => handleSelectChange(e.target.value)}
          className="neox-input appearance-none py-1.5 pr-7 text-xs min-w-[9rem]"
        >
          {enabledProviders.map((p) => (
            <optgroup key={p.id} label={p.name}>
              {p.models.map((m) => (
                <option key={`${p.id}::${m.id}`} value={`${p.id}::${m.id}`}>
                  {m.name}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-surface-500" />
      </div>
      {allowCustom && (
        <div className="flex items-center gap-1">
          <input
            type="text"
            value={customModel}
            onChange={(e) => setCustomModel(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleCustomApply();
              }
            }}
            placeholder="model id (ej. meta-llama/...:free)"
            className="neox-input w-[11rem] sm:w-[14rem] py-1.5 text-[11px] font-mono"
            title="ID de modelo personalizado (OpenRouter / custom)"
          />
          <button
            type="button"
            onClick={handleCustomApply}
            className="neox-btn-ghost px-2 py-1 text-[11px]"
          >
            Usar
          </button>
        </div>
      )}
    </div>
  );
}
