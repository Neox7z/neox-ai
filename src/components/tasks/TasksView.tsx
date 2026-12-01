import { useAppStore } from "@/stores/appStore";
import { ListTodo, CheckCircle2, XCircle, Loader2, Clock } from "lucide-react";
import type { TaskStatus } from "@/types";

const statusIcon: Record<TaskStatus, React.ReactNode> = {
  pending: <Clock className="h-4 w-4 text-surface-400" />,
  running: <Loader2 className="h-4 w-4 animate-spin text-neox-400" />,
  paused: <Clock className="h-4 w-4 text-amber-400" />,
  completed: <CheckCircle2 className="h-4 w-4 text-emerald-400" />,
  failed: <XCircle className="h-4 w-4 text-red-400" />,
  cancelled: <XCircle className="h-4 w-4 text-surface-500" />,
};

export function TasksView() {
  const tasks = useAppStore((s) => s.tasks);

  return (
    <div className="flex h-full flex-col pt-12 md:pt-0 pb-14 md:pb-0">
      <header className="flex h-12 shrink-0 items-center border-b border-surface-800 px-4">
        <h1 className="text-sm font-semibold">Tasks</h1>
      </header>

      <div className="flex-1 overflow-y-auto p-4 md:p-6">
        {tasks.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 py-20 text-center">
            <ListTodo className="h-10 w-10 text-surface-600" />
            <p className="text-sm text-surface-400">
              No background tasks yet. Agent runs and workflows will appear here.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {tasks.map((t) => (
              <div key={t.id} className="neox-card flex items-center gap-3 p-3">
                {statusIcon[t.status]}
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{t.title}</div>
                  <div className="text-xs text-surface-500">{t.status}</div>
                </div>
                {t.progress > 0 && t.progress < 100 && (
                  <div className="w-20">
                    <div className="h-1.5 overflow-hidden rounded-full bg-surface-800">
                      <div
                        className="h-full bg-neox-500 transition-all"
                        style={{ width: `${t.progress}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
