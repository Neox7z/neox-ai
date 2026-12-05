/**
 * Real-time multi-agent execution panel.
 * Renders only data from coordinator events / execution store — no simulated progress.
 */

import { useEffect, useState } from "react";
import {
  getExecution,
  listExecutions,
  requestCancel,
  subscribeExecutions,
  type ExecutionSnapshot,
} from "@/core/agents/executionStore";
import { subscribeAgentEvents } from "@/core/agents/eventBus";
import type { MultiAgentEvent } from "@/core/agents/types";
import {
  CheckCircle2,
  XCircle,
  Loader2,
  Clock,
  Ban,
  ChevronDown,
  ChevronRight,
  Bot,
} from "lucide-react";

function statusColor(status: string): string {
  switch (status) {
    case "completed":
      return "text-accent-neon";
    case "failed":
      return "text-red-400";
    case "running":
    case "planning":
      return "text-neox-400";
    case "cancelled":
      return "text-amber-400";
    case "pending":
    case "waiting":
      return "text-surface-400";
    default:
      return "text-surface-300";
  }
}

function StatusIcon({ status }: { status: string }) {
  if (status === "running" || status === "planning")
    return <Loader2 className="h-3.5 w-3.5 animate-spin" />;
  if (status === "completed") return <CheckCircle2 className="h-3.5 w-3.5" />;
  if (status === "failed") return <XCircle className="h-3.5 w-3.5" />;
  if (status === "cancelled") return <Ban className="h-3.5 w-3.5" />;
  return <Clock className="h-3.5 w-3.5" />;
}

export function ExecutionPanel({ taskId }: { taskId?: string }) {
  const [snap, setSnap] = useState<ExecutionSnapshot | null>(null);
  const [events, setEvents] = useState<MultiAgentEvent[]>([]);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [history, setHistory] = useState<ExecutionSnapshot[]>([]);

  useEffect(() => {
    const refresh = () => {
      if (taskId) {
        setSnap(getExecution(taskId) || null);
      }
      setHistory(listExecutions().slice(0, 10));
    };
    refresh();
    const unsub = subscribeExecutions(refresh);
    return unsub;
  }, [taskId]);

  useEffect(() => {
    if (!taskId) return;
    const unsub = subscribeAgentEvents((e) => {
      if (e.taskId === taskId) {
        setEvents((prev) => [...prev, e].slice(-200));
      }
    });
    return unsub;
  }, [taskId]);

  // Seed events from snapshot
  useEffect(() => {
    if (snap?.events) setEvents(snap.events);
  }, [snap?.task.id]);

  if (!taskId && history.length === 0) {
    return (
      <div className="rounded-xl border border-surface-800 bg-surface-900/50 p-4 text-sm text-surface-400">
        No multi-agent executions yet. Run <strong className="text-surface-200">Neox Main</strong> on
        a complex task to see the live plan, subagents and activity here.
      </div>
    );
  }

  const task = snap?.task;

  return (
    <div className="space-y-4">
      {task && (
        <div className="overflow-hidden rounded-xl border border-surface-700 bg-surface-900 shadow-harness">
          <div className="flex items-center justify-between border-b border-surface-800 px-4 py-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-sm font-medium text-surface-100">
                <span className={statusColor(task.status)}>
                  <StatusIcon status={task.status} />
                </span>
                <span className="truncate">{task.title}</span>
                <span className={`text-xs uppercase tracking-wide ${statusColor(task.status)}`}>
                  {task.status}
                </span>
              </div>
              {task.plan && (
                <p className="mt-1 text-xs text-surface-400 truncate">Plan: {task.plan}</p>
              )}
            </div>
            {(task.status === "running" || task.status === "planning") && (
              <button
                type="button"
                className="neox-btn-ghost text-xs text-amber-400"
                onClick={() => requestCancel(task.id)}
              >
                Cancel
              </button>
            )}
          </div>

          {/* Subtasks */}
          {task.subtasks.length > 0 && (
            <div className="border-b border-surface-800 px-4 py-3">
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-surface-500">
                Subtasks
              </h4>
              <ul className="space-y-2">
                {task.subtasks.map((st) => (
                  <li
                    key={st.id}
                    className="rounded-lg border border-surface-800 bg-surface-950/80 px-3 py-2 shadow-sm"
                  >
                    <button
                      type="button"
                      className="flex w-full items-start gap-2 text-left"
                      onClick={() =>
                        setExpanded((e) => ({ ...e, [st.id]: !e[st.id] }))
                      }
                    >
                      <span className={`mt-0.5 ${statusColor(st.status)}`}>
                        <StatusIcon status={st.status} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 text-sm text-surface-200">
                          <Bot className="h-3.5 w-3.5 text-surface-500" />
                          <span className="font-medium truncate">{st.title}</span>
                          <span className="text-xs text-surface-500">{st.assigneeAgentId}</span>
                        </div>
                        <div className="text-xs text-surface-500">
                          {st.status}
                          {st.toolCalls != null ? ` · ${st.toolCalls} tools` : ""}
                          {st.error ? ` · ${st.error}` : ""}
                        </div>
                      </div>
                      {expanded[st.id] ? (
                        <ChevronDown className="h-4 w-4 text-surface-500" />
                      ) : (
                        <ChevronRight className="h-4 w-4 text-surface-500" />
                      )}
                    </button>
                    {expanded[st.id] && (
                      <div className="mt-2 space-y-1 border-t border-surface-800 pt-2 text-xs text-surface-400">
                        <p className="whitespace-pre-wrap text-surface-300">
                          {st.instruction}
                        </p>
                        {st.result && (
                          <pre className="max-h-40 overflow-auto rounded bg-surface-950 p-2 text-surface-300 whitespace-pre-wrap">
                            {st.result}
                          </pre>
                        )}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Activity log */}
          <div className="px-4 py-3">
            <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-surface-500">
              Activity
            </h4>
            <ul className="max-h-48 space-y-1 overflow-y-auto text-xs">
              {events.length === 0 && (
                <li className="text-surface-500">Waiting for events…</li>
              )}
              {events.map((e, i) => (
                <li key={`${e.at}-${i}`} className="flex gap-2 text-surface-400">
                  <span className="shrink-0 text-surface-600">
                    {new Date(e.at).toLocaleTimeString()}
                  </span>
                  <span className="text-surface-500">{e.type}</span>
                  <span className="text-surface-300 truncate">{e.message}</span>
                </li>
              ))}
            </ul>
          </div>

          {task.finalReport && (
            <div className="border-t border-surface-800 px-4 py-3">
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-surface-500">
                Final report
              </h4>
              <pre className="max-h-56 overflow-auto whitespace-pre-wrap text-sm text-surface-200">
                {task.finalReport}
              </pre>
            </div>
          )}
          {task.error && (
            <div className="border-t border-surface-800 px-4 py-2 text-xs text-amber-400">
              {task.error}
            </div>
          )}
        </div>
      )}

      {/* History */}
      {history.length > 0 && (
        <div>
          <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-surface-500">
            Recent executions
          </h4>
          <ul className="space-y-1">
            {history.map((h) => (
              <li
                key={h.task.id}
                className="flex items-center gap-2 rounded-lg border border-surface-800/60 px-3 py-2 text-xs text-surface-400"
              >
                <span className={statusColor(h.task.status)}>
                  <StatusIcon status={h.task.status} />
                </span>
                <span className="truncate text-surface-300">{h.task.title}</span>
                <span className="ml-auto shrink-0">{h.task.status}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
