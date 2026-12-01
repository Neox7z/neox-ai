/**
 * Client-side store of multi-agent executions for UI + localStorage mirror.
 * SQLite persistence is handled via Tauri IPC when available.
 */

import type { AgentTask, MultiAgentEvent } from "./types";

export interface ExecutionSnapshot {
  task: AgentTask;
  events: MultiAgentEvent[];
  updatedAt: string;
}

const executions = new Map<string, ExecutionSnapshot>();
const changeListeners = new Set<() => void>();

function notify() {
  changeListeners.forEach((l) => {
    try {
      l();
    } catch {
      /* ignore */
    }
  });
}

export function upsertExecution(task: AgentTask, events: MultiAgentEvent[] = []) {
  const prev = executions.get(task.id);
  executions.set(task.id, {
    task,
    events: events.length ? events : prev?.events || [],
    updatedAt: new Date().toISOString(),
  });
  notify();
  // Best-effort localStorage
  try {
    const slim = {
      task,
      events: (events.length ? events : prev?.events || []).slice(-100),
      updatedAt: new Date().toISOString(),
    };
    localStorage.setItem(`neox:exec:${task.id}`, JSON.stringify(slim));
    const ids = listExecutionIds();
    if (!ids.includes(task.id)) {
      localStorage.setItem("neox:exec:index", JSON.stringify([task.id, ...ids].slice(0, 50)));
    }
  } catch {
    /* quota */
  }
}

export function appendEvent(taskId: string, event: MultiAgentEvent) {
  const snap = executions.get(taskId);
  if (!snap) return;
  snap.events.push(event);
  snap.updatedAt = new Date().toISOString();
  executions.set(taskId, { ...snap });
  notify();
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

export function loadExecutionsFromStorage() {
  for (const id of listExecutionIds()) {
    try {
      const raw = localStorage.getItem(`neox:exec:${id}`);
      if (!raw) continue;
      const snap = JSON.parse(raw) as ExecutionSnapshot;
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

/** Cancellation flags keyed by task id */
const cancelFlags = new Map<string, { cancelled: boolean }>();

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
  notify();
}
