/**
 * Multi-agent execution store with optional SQLite persistence via Tauri IPC.
 * Strategy: debounce writes; always flush on terminal states.
 */

import type { AgentTask, MultiAgentEvent } from "./types";
import { isTauri } from "@/lib/tauri";

export interface ExecutionSnapshot {
  task: AgentTask;
  events: MultiAgentEvent[];
  updatedAt: string;
  persistError?: string;
}

const executions = new Map<string, ExecutionSnapshot>();
const changeListeners = new Set<() => void>();
const cancelFlags = new Map<string, { cancelled: boolean }>();
const pendingWrite = new Map<string, ReturnType<typeof setTimeout>>();

function notify() {
  changeListeners.forEach((l) => {
    try {
      l();
    } catch {
      /* ignore */
    }
  });
}

function taskToRow(task: AgentTask, events: MultiAgentEvent[]) {
  return {
    id: task.id,
    conversation_id: task.conversationId || null,
    title: task.title,
    input: task.input,
    status: task.status,
    plan: task.plan ?? null,
    final_report: task.finalReport ?? null,
    error: task.error ?? null,
    coordinator_agent_id: task.coordinatorAgentId ?? null,
    subtasks_json: JSON.stringify(task.subtasks || []),
    events_json: JSON.stringify(events.slice(-200)),
    created_at: task.createdAt,
    started_at: task.startedAt ?? null,
    finished_at: task.finishedAt ?? null,
  };
}

async function persistToSqlite(snap: ExecutionSnapshot): Promise<void> {
  if (!isTauri()) return;
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    await invoke("save_agent_execution", {
      row: taskToRow(snap.task, snap.events),
    });
    if (snap.persistError) {
      snap.persistError = undefined;
      notify();
    }
  } catch (err) {
    snap.persistError = err instanceof Error ? err.message : String(err);
    notify();
  }
}

function schedulePersist(taskId: string, immediate = false) {
  const snap = executions.get(taskId);
  if (!snap) return;

  // Always mirror localStorage
  try {
    localStorage.setItem(
      `neox:exec:${taskId}`,
      JSON.stringify({
        task: snap.task,
        events: snap.events.slice(-100),
        updatedAt: snap.updatedAt,
      })
    );
    const ids = listExecutionIds();
    if (!ids.includes(taskId)) {
      localStorage.setItem(
        "neox:exec:index",
        JSON.stringify([taskId, ...ids].slice(0, 50))
      );
    }
  } catch {
    /* quota */
  }

  const terminal = ["completed", "failed", "cancelled"].includes(
    snap.task.status
  );
  if (immediate || terminal) {
    const prev = pendingWrite.get(taskId);
    if (prev) clearTimeout(prev);
    pendingWrite.delete(taskId);
    void persistToSqlite(snap);
    return;
  }

  if (pendingWrite.has(taskId)) return;
  const t = setTimeout(() => {
    pendingWrite.delete(taskId);
    const s = executions.get(taskId);
    if (s) void persistToSqlite(s);
  }, 750);
  pendingWrite.set(taskId, t);
}

export function upsertExecution(
  task: AgentTask,
  events: MultiAgentEvent[] = []
) {
  const prev = executions.get(task.id);
  const mergedEvents = events.length
    ? events
    : prev?.events || [];
  const snap: ExecutionSnapshot = {
    task,
    events: mergedEvents,
    updatedAt: new Date().toISOString(),
    persistError: prev?.persistError,
  };
  executions.set(task.id, snap);
  notify();
  schedulePersist(task.id, ["completed", "failed", "cancelled"].includes(task.status));
}

export function appendEvent(taskId: string, event: MultiAgentEvent) {
  const snap = executions.get(taskId);
  if (!snap) return;
  snap.events.push(event);
  snap.updatedAt = new Date().toISOString();
  executions.set(taskId, { ...snap });
  notify();
  schedulePersist(taskId);
}

export function getExecution(taskId: string): ExecutionSnapshot | undefined {
  return executions.get(taskId);
}

export function listExecutions(): ExecutionSnapshot[] {
  return [...executions.values()].sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt)
  );
}

export function listExecutionIds(): string[] {
  try {
    return JSON.parse(localStorage.getItem("neox:exec:index") || "[]");
  } catch {
    return [];
  }
}

function rowToSnapshot(row: any): ExecutionSnapshot {
  let subtasks = [];
  let events: MultiAgentEvent[] = [];
  try {
    subtasks = row.subtasks_json ? JSON.parse(row.subtasks_json) : [];
  } catch {
    /* ignore */
  }
  try {
    events = row.events_json ? JSON.parse(row.events_json) : [];
  } catch {
    /* ignore */
  }
  return {
    task: {
      id: row.id,
      title: row.title,
      input: row.input,
      status: row.status,
      plan: row.plan ?? undefined,
      finalReport: row.final_report ?? undefined,
      error: row.error ?? undefined,
      coordinatorAgentId: row.coordinator_agent_id || "neox-main",
      subtasks,
      createdAt: row.created_at,
      startedAt: row.started_at ?? undefined,
      finishedAt: row.finished_at ?? undefined,
      conversationId: row.conversation_id || "",
    },
    events,
    updatedAt: row.finished_at || row.started_at || row.created_at,
  };
}

/** Load from SQLite (preferred) then localStorage. Marks interrupted runs. */
export async function loadExecutionsFromStorage(): Promise<void> {
  if (isTauri()) {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      const rows = await invoke<any[]>("list_agent_executions", { limit: 50 });
      for (const row of rows || []) {
        const snap = rowToSnapshot(row);
        // Interrupted: was running when app closed
        if (
          snap.task.status === "running" ||
          snap.task.status === "planning"
        ) {
          snap.task.status = "failed";
          snap.task.error =
            snap.task.error ||
            "Interrupted (application closed while running). Not auto-resumed for safety.";
          snap.task.finishedAt = new Date().toISOString();
          // Persist corrected status
          executions.set(snap.task.id, snap);
          void persistToSqlite(snap);
        } else {
          executions.set(snap.task.id, snap);
        }
      }
      notify();
      return;
    } catch {
      /* fall through to localStorage */
    }
  }

  for (const id of listExecutionIds()) {
    try {
      const raw = localStorage.getItem(`neox:exec:${id}`);
      if (!raw) continue;
      const snap = JSON.parse(raw) as ExecutionSnapshot;
      if (
        snap.task.status === "running" ||
        snap.task.status === "planning"
      ) {
        snap.task.status = "failed";
        snap.task.error =
          "Interrupted (previous session). Not auto-resumed for safety.";
        snap.task.finishedAt = new Date().toISOString();
      }
      executions.set(id, snap);
    } catch {
      /* ignore */
    }
  }
  notify();
}

export function subscribeExecutions(listener: () => void): () => void {
  changeListeners.add(listener);
  return () => changeListeners.delete(listener);
}

export function getCancelFlag(taskId: string): { cancelled: boolean } {
  let f = cancelFlags.get(taskId);
  if (!f) {
    f = { cancelled: false };
    cancelFlags.set(taskId, f);
  }
  return f;
}

export function requestCancel(taskId: string) {
  const f = getCancelFlag(taskId);
  f.cancelled = true;
  const snap = executions.get(taskId);
  if (snap && (snap.task.status === "running" || snap.task.status === "planning")) {
    // Optimistic UI; coordinator will finalize
    snap.task.status = "cancelled";
    snap.updatedAt = new Date().toISOString();
    executions.set(taskId, { ...snap });
    notify();
    schedulePersist(taskId, true);
  } else {
    notify();
  }
}

export async function flushExecution(taskId: string) {
  const prev = pendingWrite.get(taskId);
  if (prev) clearTimeout(prev);
  pendingWrite.delete(taskId);
  const snap = executions.get(taskId);
  if (snap) await persistToSqlite(snap);
}
