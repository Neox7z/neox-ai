/**
 * In-process event bus for multi-agent execution.
 * UI subscribes; coordinator publishes real events only.
 */

import type { MultiAgentEvent } from "./types";

type Listener = (e: MultiAgentEvent) => void;

const listeners = new Set<Listener>();
const history: MultiAgentEvent[] = [];
const MAX_HISTORY = 500;

export function publishAgentEvent(e: MultiAgentEvent) {
  history.push(e);
  if (history.length > MAX_HISTORY) history.shift();
  listeners.forEach((l) => {
    try {
      l(e);
    } catch {
      /* ignore subscriber errors */
    }
  });
}

export function subscribeAgentEvents(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getAgentEventHistory(taskId?: string): MultiAgentEvent[] {
  if (!taskId) return [...history];
  return history.filter((e) => e.taskId === taskId);
}

export function clearAgentEventHistory() {
  history.length = 0;
}
