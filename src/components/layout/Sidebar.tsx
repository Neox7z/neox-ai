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

  const createNewChat = () => {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    addConversation({
      id,
      title: "New conversation",
      mode: "balanced",
      messages: [],
      createdAt: now,
      updatedAt: now,
    });
    setActiveConversationId(id);
    setActiveView("chat");
  };

  return (
    <aside
      className={clsx(
        "flex h-full flex-col border-r border-surface-800 bg-surface-950/80 transition-all duration-200",
        collapsed ? "w-[68px]" : "w-64"
      )}
    >
      {/* Header */}
      <div className="flex h-14 items-center justify-between border-b border-surface-800 px-3">
        {!collapsed && (
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-neox-500 to-accent-purple shadow-glow">
              <Sparkles className="h-4 w-4 text-white" />
            </div>
            <span className="text-sm font-semibold tracking-tight">Neox AI</span>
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

      {/* New chat */}
      <div className="p-2">
        <button
          onClick={createNewChat}
          className={clsx(
            "neox-btn-primary w-full",
            collapsed && "px-0 justify-center"
          )}
        >
          <Plus className="h-4 w-4" />
          {!collapsed && <span>New session</span>}
        </button>
      </div>

      {/* Navigation */}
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
                collapsed && "justify-center px-0"
              )}
              title={item.label}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {!collapsed && <span>{item.label}</span>}
            </button>
          );
        })}
      </nav>

      {/* Recent conversations */}
      {!collapsed && (
        <div className="mt-4 flex flex-1 flex-col overflow-hidden px-2">
          <div className="mb-2 px-2 text-xs font-medium uppercase tracking-wider text-surface-500">
            Recent
          </div>
          <div className="flex-1 space-y-0.5 overflow-y-auto">
            {conversations.slice(0, 20).map((c) => (
              <button
                key={c.id}
                onClick={() => {
                  setActiveConversationId(c.id);
                  setActiveView("chat");
                }}
                className={clsx(
                  "w-full truncate rounded-lg px-3 py-2 text-left text-sm transition-colors",
                  c.id === activeConversationId
                    ? "bg-surface-800 text-surface-100"
                    : "text-surface-400 hover:bg-surface-800/60 hover:text-surface-200"
                )}
              >
                {c.title || "Untitled"}
              </button>
            ))}
            {conversations.length === 0 && (
              <p className="px-3 py-2 text-xs text-surface-600">No conversations yet</p>
            )}
          </div>
        </div>
      )}

      {/* Footer */}
      <div className="border-t border-surface-800 p-3">
        {!collapsed && (
          <div className="text-[10px] text-surface-600">
            v0.1.0 · AI Agent Workstation
          </div>
        )}
      </div>
    </aside>
  );
}
