import { create } from "zustand";
import { persist } from "zustand/middleware";
import type {
  AppSettings,
  Conversation,
  Project,
  ProviderConfig,
  AgentDefinition,
  Task,
  SkillDefinition,
  WorkflowDefinition,
  McpServerConfig,
  ExecutionMode,
} from "@/types";

interface AppState {
  // UI
  sidebarCollapsed: boolean;
  activeView: "chat" | "agents" | "skills" | "workflows" | "tasks" | "lab" | "settings";
  mobileNavOpen: boolean;

  // Data
  conversations: Conversation[];
  activeConversationId: string | null;
  projects: Project[];
  activeProjectId: string | null;
  providers: ProviderConfig[];
  agents: AgentDefinition[];
  skills: SkillDefinition[];
  workflows: WorkflowDefinition[];
  tasks: Task[];
  mcpServers: McpServerConfig[];
  settings: AppSettings;

  // Actions
  setSidebarCollapsed: (v: boolean) => void;
  setActiveView: (v: AppState["activeView"]) => void;
  setMobileNavOpen: (v: boolean) => void;

  setConversations: (c: Conversation[]) => void;
  addConversation: (c: Conversation) => void;
  updateConversation: (id: string, patch: Partial<Conversation>) => void;
  setActiveConversationId: (id: string | null) => void;

  setProjects: (p: Project[]) => void;
  setActiveProjectId: (id: string | null) => void;

  setProviders: (p: ProviderConfig[]) => void;
  upsertProvider: (p: ProviderConfig) => void;
  removeProvider: (id: string) => void;

  setAgents: (a: AgentDefinition[]) => void;
  upsertAgent: (a: AgentDefinition) => void;

  setSkills: (s: SkillDefinition[]) => void;
  setWorkflows: (w: WorkflowDefinition[]) => void;
  setTasks: (t: Task[]) => void;
  upsertTask: (t: Task) => void;

  setMcpServers: (m: McpServerConfig[]) => void;
  updateSettings: (patch: Partial<AppSettings>) => void;
}

const defaultSettings: AppSettings = {
  theme: "dark",
  language: "en",
  defaultMode: "balanced",
  permissionProfile: "assisted",
  autoSave: true,
  streamResponses: true,
  showTokenUsage: true,
  maxConcurrentAgents: 3,
  telemetry: false,
};

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      sidebarCollapsed: false,
      activeView: "chat",
      mobileNavOpen: false,

      conversations: [],
      activeConversationId: null,
      projects: [],
      activeProjectId: null,
      providers: [],
      agents: [],
      skills: [],
      workflows: [],
      tasks: [],
      mcpServers: [],
      settings: defaultSettings,

      setSidebarCollapsed: (v) => set({ sidebarCollapsed: v }),
      setActiveView: (v) => set({ activeView: v }),
      setMobileNavOpen: (v) => set({ mobileNavOpen: v }),

      setConversations: (c) => set({ conversations: c }),
      addConversation: (c) =>
        set((s) => ({ conversations: [c, ...s.conversations] })),
      updateConversation: (id, patch) =>
        set((s) => ({
          conversations: s.conversations.map((c) =>
            c.id === id ? { ...c, ...patch, updatedAt: new Date().toISOString() } : c
          ),
        })),
      setActiveConversationId: (id) => set({ activeConversationId: id }),

      setProjects: (p) => set({ projects: p }),
      setActiveProjectId: (id) => set({ activeProjectId: id }),

      setProviders: (p) => set({ providers: p }),
      upsertProvider: (p) =>
        set((s) => {
          const idx = s.providers.findIndex((x) => x.id === p.id);
          if (idx >= 0) {
            const next = [...s.providers];
            next[idx] = p;
            return { providers: next };
          }
          return { providers: [...s.providers, p] };
        }),
      removeProvider: (id) =>
        set((s) => ({ providers: s.providers.filter((p) => p.id !== id) })),

      setAgents: (a) => set({ agents: a }),
      upsertAgent: (a) =>
        set((s) => {
          const idx = s.agents.findIndex((x) => x.id === a.id);
          if (idx >= 0) {
            const next = [...s.agents];
            next[idx] = a;
            return { agents: next };
          }
          return { agents: [...s.agents, a] };
        }),

      setSkills: (s) => set({ skills: s }),
      setWorkflows: (w) => set({ workflows: w }),
      setTasks: (t) => set({ tasks: t }),
      upsertTask: (t) =>
        set((s) => {
          const idx = s.tasks.findIndex((x) => x.id === t.id);
          if (idx >= 0) {
            const next = [...s.tasks];
            next[idx] = t;
            return { tasks: next };
          }
          return { tasks: [t, ...s.tasks] };
        }),

      setMcpServers: (m) => set({ mcpServers: m }),
      updateSettings: (patch) =>
        set((s) => ({ settings: { ...s.settings, ...patch } })),
    }),
    {
      name: "neox-ai-storage",
      partialize: (s) => ({
        settings: s.settings,
        providers: s.providers.map((p) => ({
          ...p,
          // Never persist raw keys in localStorage long-term in production;
          // use secure storage via Tauri.
          apiKeyEncrypted: undefined,
        })),
        conversations: s.conversations.slice(0, 50),
        projects: s.projects,
        agents: s.agents.filter((a) => !a.isBuiltin),
        skills: s.skills.filter((sk) => !sk.isBuiltin),
      }),
    }
  )
);
