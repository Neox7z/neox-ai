import { MessageSquare, Bot, Puzzle, ListTodo, Settings, Menu, X } from "lucide-react";
import { useAppStore } from "@/stores/appStore";
import { clsx } from "clsx";

const items = [
  { id: "chat" as const, label: "Chat", icon: MessageSquare },
  { id: "agents" as const, label: "Agents", icon: Bot },
  { id: "skills" as const, label: "Skills", icon: Puzzle },
  { id: "tasks" as const, label: "Tasks", icon: ListTodo },
  { id: "settings" as const, label: "Settings", icon: Settings },
];

export function MobileNav() {
  const activeView = useAppStore((s) => s.activeView);
  const setActiveView = useAppStore((s) => s.setActiveView);
  const mobileNavOpen = useAppStore((s) => s.mobileNavOpen);
  const setMobileNavOpen = useAppStore((s) => s.setMobileNavOpen);

  return (
    <>
      {/* Top bar for mobile */}
      <div className="fixed left-0 right-0 top-0 z-40 flex h-12 items-center justify-between border-b border-surface-800 bg-surface-900/95 px-3 backdrop-blur md:hidden">
        <button
          onClick={() => setMobileNavOpen(!mobileNavOpen)}
          className="neox-btn-ghost p-2"
        >
          {mobileNavOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
        <span className="text-sm font-semibold">Neox AI</span>
        <div className="w-9" />
      </div>

      {/* Overlay menu */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-30 bg-surface-950/80 pt-12 md:hidden">
          <nav className="flex flex-col gap-1 p-4">
            {items.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setActiveView(item.id);
                    setMobileNavOpen(false);
                  }}
                  className={clsx(
                    "flex items-center gap-3 rounded-xl px-4 py-3 text-left text-base",
                    activeView === item.id
                      ? "bg-surface-800 text-white"
                      : "text-surface-300"
                  )}
                >
                  <Icon className="h-5 w-5" />
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>
      )}

      {/* Bottom tab bar */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 flex h-14 items-center justify-around border-t border-surface-800 bg-surface-900/95 backdrop-blur md:hidden">
        {items.map((item) => {
          const Icon = item.icon;
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveView(item.id)}
              className={clsx(
                "flex flex-1 flex-col items-center gap-0.5 py-1 text-[10px]",
                active ? "text-accent" : "text-surface-500"
              )}
            >
              <Icon className="h-5 w-5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
