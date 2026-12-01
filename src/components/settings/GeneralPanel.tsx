import { useAppStore } from "@/stores/appStore";
import type { ExecutionMode, PermissionProfile } from "@/types";

export function GeneralPanel() {
  const settings = useAppStore((s) => s.settings);
  const updateSettings = useAppStore((s) => s.updateSettings);

  return (
    <div className="max-w-lg space-y-6">
      <div>
        <h2 className="text-base font-medium">General</h2>
        <p className="mt-1 text-sm text-surface-400">Core application preferences.</p>
      </div>

      <div className="space-y-4">
        <div>
          <label className="mb-1.5 block text-sm text-surface-300">Default mode</label>
          <select
            value={settings.defaultMode}
            onChange={(e) =>
              updateSettings({ defaultMode: e.target.value as ExecutionMode })
            }
            className="neox-input"
          >
            <option value="fast">Fast</option>
            <option value="balanced">Balanced</option>
            <option value="reasoning">Reasoning</option>
            <option value="coding">Coding</option>
            <option value="research">Research</option>
            <option value="multi-agent">Multi-Agent</option>
            <option value="local">Local Models</option>
          </select>
        </div>

        <div>
          <label className="mb-1.5 block text-sm text-surface-300">
            Max concurrent agents
          </label>
          <input
            type="number"
            min={1}
            max={10}
            value={settings.maxConcurrentAgents}
            onChange={(e) =>
              updateSettings({ maxConcurrentAgents: Number(e.target.value) || 1 })
            }
            className="neox-input w-24"
          />
        </div>

        <label className="flex items-center gap-3 text-sm">
          <input
            type="checkbox"
            checked={settings.streamResponses}
            onChange={(e) => updateSettings({ streamResponses: e.target.checked })}
            className="rounded border-surface-600"
          />
          Stream responses
        </label>

        <label className="flex items-center gap-3 text-sm">
          <input
            type="checkbox"
            checked={settings.showTokenUsage}
            onChange={(e) => updateSettings({ showTokenUsage: e.target.checked })}
            className="rounded border-surface-600"
          />
          Show token usage
        </label>

        <label className="flex items-center gap-3 text-sm">
          <input
            type="checkbox"
            checked={settings.autoSave}
            onChange={(e) => updateSettings({ autoSave: e.target.checked })}
            className="rounded border-surface-600"
          />
          Auto-save conversations
        </label>
      </div>
    </div>
  );
}
