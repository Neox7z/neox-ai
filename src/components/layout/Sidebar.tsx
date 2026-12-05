import {
  MessageSquare,
  Bot,
  Puzzle,
  GitBranch,
  ListTodo,
  FlaskConical,
  Settings,
  ChevronLeft,
  ChevronRight,
  Plus,
  Sparkles,
  Zap,
} from "lucide-react";
import { useAppStore } from "@/stores/appStore";
import { clsx } from "clsx";

const navItems = [
  { id: "chat" as const, label: "Chat", icon: MessageSquare },
  { id: "agents" as const, label: "Agents", icon: Bot },
  { id: "skills" as const, label: "Skills", icon: Puzzle },
  { id: "workflows" as const, label: "Workflows", icon: GitBranch },
  { id: "tasks" as const, label: "Tasks", icon: ListTodo },
  { id: "lab" as const, label: "Tech Lab", icon: FlaskConical },
  { id: "settings" as const, label: "Settings", icon: Settings },
];

interface SidebarProps {
  collapsed: boolean;
}

export function Sidebar({ collapsed }: SidebarProps) {
  const activeView = useAppStore((s) => s.activeView);
  const setActiveView = useAppStore((s) => s.setActiveView);
  const setSidebarCollapsed = useAppStore((s) => s.setSidebarCollapsed);
  const conversations = useAppStore((s) => s.conversations);
  const activeConversationId = useAppStore((s) => s.activeConversationId);
  const setActiveConversationId = useAppStore((s) => s.setActiveConversationId);
  const addConversation = useAppStore((s) => s.addConversation);
  const settings = useAppStore((s) => s.settings);

  const createNewChat = () => {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    addConversation({
      id,
      title: "New conversation",
      mode: "balanced",
      messages: [],
      modelId: settings.defaultModelId,
      providerId: settings.defaultProviderId,
      createdAt: now,
      updatedAt: now,
    });
    setActiveConversationId(id);
    setActiveView("chat");
  };

  return (
    <aside
      className={clsx(
        "flex h-full flex-col border-r border-surface-800 bg-[#0a0a0a] transition-all duration-200",
        collapsed ? "w-[68px]" : "w-64"
      )}
    >
      <div className="flex h-14 items-center justify-between border-b border-surface-800 px-3">
        {!collapsed && (
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-neox-gradient shadow-glow">
              <Sparkles className="h-4 w-4 text-white" />
            </div>
            <span className="text-sm font-semibold tracking-tight text-white">Neox AI</span>
          </div>
        )}
        <button
          onClick={() => setSidebarCollapsed(!collapsed)}
          className="neox-btn-ghost p-1.5"
          title={collapsed ? "Expand" : "Collapse"}
        >
          {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </button>
      </div>

      <div className="p-2">
        <button
          onClick={createNewChat}
          className={clsx(
            "neox-btn-primary w-full",
            collapsed && "px-0"
          )}
        >
          <Plus className="h-4 w-4" />
          {!collapsed && <span>Nuevo chat</span>}
        </button>
      </div>

      <nav className="flex flex-col gap-0.5 px-2 py-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveView(item.id)}
              className={clsx(
                "neox-sidebar-item",
                active && "neox-sidebar-item-active",
                collapsed && "justify-center px-2"
              )}
              title={item.label}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {!collapsed && <span>{item.label}</span>}
            </button>
          );
        })}
      </nav>

      {!collapsed && conversations.length > 0 && (
        <div className="mt-3 flex min-h-0 flex-1 flex-col overflow-hidden px-2">
          <div className="mb-1 px-2 text-[10px] font-medium uppercase tracking-wider text-surface-500">
            Recientes
          </div>
          <div className="flex-1 space-y-0.5 overflow-y-auto scroll-thin">
            {conversations.slice(0, 12).map((c) => (
              <button
                key={c.id}
                onClick={() => {
                  setActiveConversationId(c.id);
                  setActiveView("chat");
                }}
                className={clsx(
                  "w-full truncate rounded-lg px-3 py-2 text-left text-xs transition-colors",
                  c.id === activeConversationId
                    ? "bg-white/[0.06] text-white"
                    : "text-surface-400 hover:bg-white/[0.04] hover:text-surface-200"
                )}
              >
                {c.title || "Conversation"}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="mt-auto border-t border-surface-800 p-2 space-y-2">
        {!collapsed && (
          <button
            type="button"
            className="w-full rounded-xl bg-neox-gradient-soft border border-neox-500/20 px-3 py-2.5 text-left transition hover:border-neox-500/40"
            onClick={() => {}}
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-white">
              <Zap className="h-3.5 w-3.5 text-accent-purple" />
              Upgrade
            </div>
            <p className="mt-0.5 text-[10px] text-surface-400">Pro agents & more capacity</p>
          </button>
        )}
        <div
          className={clsx(
            "flex items-center gap-2 rounded-xl border border-surface-800 bg-surface-900 px-2.5 py-2",
            collapsed && "justify-center"
          )}
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-neox-gradient text-xs font-bold text-white">
            N
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <div className="truncate text-xs font-medium text-white">Neox User</div>
              <div className="truncate text-[10px] text-surface-500">local@neox.ai</div>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
