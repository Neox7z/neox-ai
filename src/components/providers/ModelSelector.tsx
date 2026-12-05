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
  const settings = useAppStore((s) => s.settings);

  const enabledProviders = providers.filter((p) => p.enabled);
  const allModels = enabledProviders.flatMap((p) =>
    p.models.map((m) => ({ ...m, providerName: p.name, providerConfigId: p.id }))
  );

  // Exact provider + model first so keys/base URLs never cross
  const selected =
    allModels.find(
      (m) => m.providerConfigId === currentProviderId && m.id === currentModelId
    ) ||
    allModels.find(
      (m) =>
        m.providerConfigId === settings.defaultProviderId && m.id === currentModelId
    ) ||
    allModels.find((m) => m.id === currentModelId) ||
    allModels.find((m) => m.id === settings.defaultModelId) ||
    allModels[0];

  const handleChange = (value: string) => {
    const [providerConfigId, modelId] = value.split("::");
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

  if (allModels.length === 0) {
    return (
      <span className="rounded-lg border border-surface-700 px-2 py-1 text-xs text-surface-500">
        No models
      </span>
    );
  }

  return (
    <div className="relative">
      <select
        value={selected ? `${selected.providerConfigId}::${selected.id}` : ""}
        onChange={(e) => handleChange(e.target.value)}
        className="neox-input appearance-none py-1.5 pr-7 text-xs"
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
  );
}
