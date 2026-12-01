import { McpPanel } from "./McpPanel";
import { useState } from "react";
import { useAppStore } from "@/stores/appStore";
import { ProvidersPanel } from "./ProvidersPanel";
import { GeneralPanel } from "./GeneralPanel";
import { PermissionsPanel } from "./PermissionsPanel";
import { AboutPanel } from "./AboutPanel";
import { clsx } from "clsx";

const sections = [
  { id: "general", label: "General" },
  { id: "providers", label: "Providers & Models" },
  { id: "permissions", label: "Permissions" },
  { id: "mcp", label: "MCP Servers" },
  { id: "appearance", label: "Appearance" },
  { id: "memory", label: "Memory" },
  { id: "about", label: "About" },
] as const;

type SectionId = (typeof sections)[number]["id"];

export function SettingsView() {
  const [section, setSection] = useState<SectionId>("providers");

  return (
    <div className="flex h-full flex-col pt-12 md:pt-0 pb-14 md:pb-0">
      <header className="flex h-12 shrink-0 items-center border-b border-surface-800 px-4">
        <h1 className="text-sm font-semibold">Settings</h1>
      </header>

      <div className="flex flex-1 overflow-hidden">
        {/* Section nav */}
        <nav className="hidden w-48 shrink-0 flex-col gap-0.5 border-r border-surface-800 p-3 md:flex">
          {sections.map((s) => (
            <button
              key={s.id}
              onClick={() => setSection(s.id)}
              className={clsx(
                "rounded-lg px-3 py-2 text-left text-sm transition-colors",
                section === s.id
                  ? "bg-surface-800 text-surface-100"
                  : "text-surface-400 hover:bg-surface-800/50 hover:text-surface-200"
              )}
            >
              {s.label}
            </button>
          ))}
        </nav>

        {/* Mobile section selector */}
        <div className="border-b border-surface-800 p-2 md:hidden">
          <select
            value={section}
            onChange={(e) => setSection(e.target.value as SectionId)}
            className="neox-input"
          >
            {sections.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 md:p-6">
          {section === "general" && <GeneralPanel />}
          {section === "providers" && <ProvidersPanel />}
          {section === "permissions" && <PermissionsPanel />}
          {section === "mcp" && <McpPanel />}
          {section === "appearance" && <AppearancePanel />}
          {section === "memory" && <MemoryPanel />}
          {section === "about" && <AboutPanel />}
        </div>
      </div>
    </div>
  );
}

function AppearancePanel() {
  const settings = useAppStore((s) => s.settings);
  const updateSettings = useAppStore((s) => s.updateSettings);

  return (
    <div className="max-w-lg space-y-6">
      <div>
        <h2 className="text-base font-medium">Appearance</h2>
        <p className="mt-1 text-sm text-surface-400">Theme and visual preferences.</p>
      </div>
      <div>
        <label className="mb-1.5 block text-sm text-surface-300">Theme</label>
        <select
          value={settings.theme}
          onChange={(e) =>
            updateSettings({ theme: e.target.value as "dark" | "light" | "system" })
          }
          className="neox-input"
        >
          <option value="dark">Dark</option>
          <option value="light">Light</option>
          <option value="system">System</option>
        </select>
      </div>
    </div>
  );
}

function MemoryPanel() {
  return (
    <div className="max-w-lg space-y-4">
      <div>
        <h2 className="text-base font-medium">Memory</h2>
        <p className="mt-1 text-sm text-surface-400">
          Conversation and project memory is stored locally with SQLite.
          Semantic search with embeddings is planned for a later release.
        </p>
      </div>
      <div className="neox-card p-4 text-sm text-surface-400">
        Memory controls (clear project memory, export, etc.) will appear here once
        the local database layer is fully wired.
      </div>
    </div>
  );
}
