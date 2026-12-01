import { useAppStore } from "@/stores/appStore";
import type { PermissionProfile } from "@/types";

const PROFILES: { id: PermissionProfile; label: string; description: string }[] = [
  {
    id: "read-only",
    label: "Read Only",
    description: "Can read files and browse. Cannot write, run terminal, or modify the system.",
  },
  {
    id: "assisted",
    label: "Assisted",
    description: "Default. Asks confirmation for sensitive operations (write, terminal, network).",
  },
  {
    id: "developer",
    label: "Developer",
    description: "Full access to project workspace, terminal and tools within configured limits.",
  },
  {
    id: "lab",
    label: "Lab",
    description: "Technical laboratory mode. Enables analysis tools in authorized environments only.",
  },
  {
    id: "custom",
    label: "Custom",
    description: "Fine-grained permission matrix (coming in a later release).",
  },
];

export function PermissionsPanel() {
  const settings = useAppStore((s) => s.settings);
  const updateSettings = useAppStore((s) => s.updateSettings);

  return (
    <div className="max-w-lg space-y-6">
      <div>
        <h2 className="text-base font-medium">Permissions</h2>
        <p className="mt-1 text-sm text-surface-400">
          Control what Neox AI agents and tools are allowed to do.
        </p>
      </div>

      <div className="space-y-3">
        {PROFILES.map((p) => (
          <label
            key={p.id}
            className="neox-card flex cursor-pointer gap-3 p-4 transition-colors hover:border-surface-600"
          >
            <input
              type="radio"
              name="permissionProfile"
              checked={settings.permissionProfile === p.id}
              onChange={() => updateSettings({ permissionProfile: p.id })}
              className="mt-1"
            />
            <div>
              <div className="font-medium">{p.label}</div>
              <div className="mt-0.5 text-sm text-surface-400">{p.description}</div>
            </div>
          </label>
        ))}
      </div>

      <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 p-3 text-xs text-amber-200/80">
        Security note: Terminal, file write and network tools require explicit confirmation
        under Assisted profile. Never grant Lab or Developer profiles on untrusted machines
        without understanding the implications.
      </div>
    </div>
  );
}
