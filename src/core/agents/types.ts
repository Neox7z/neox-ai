/**
 * Multi-agent structured types — tasks, messages, reports.
 */

export type TaskStatus =
  | "pending"
  | "planning"
  | "running"
  | "waiting"
  | "completed"
  | "failed"
  | "cancelled";

export type SubtaskStatus =
  | "pending"
  | "assigned"
  | "running"
  | "completed"
  | "failed"
  | "cancelled"
  | "skipped";

export interface AgentTask {
  id: string;
  title: string;
  input: string;
  status: TaskStatus;
  plan?: string;
  subtasks: AgentSubtask[];
  coordinatorAgentId: string;
  createdAt: string;
  startedAt?: string;
  finishedAt?: string;
  finalReport?: string;
  error?: string;
  conversationId: string;
}

export interface AgentSubtask {
  id: string;
  parentTaskId: string;
  title: string;
  instruction: string;
  assigneeAgentId: string;
  status: SubtaskStatus;
  dependsOn: string[];
  result?: string;
  error?: string;
  startedAt?: string;
  finishedAt?: string;
  toolCalls?: number;
}

export interface DelegationPlan {
  strategy: "direct" | "delegate" | "parallel" | "pipeline";
  rationale: string;
  subtasks: Array<{
    title: string;
    instruction: string;
    assigneeAgentId: string;
    dependsOnIndexes: number[];
  }>;
}

export interface MultiAgentLimits {
  maxSubagents: number;
  maxDepth: number;
  maxConcurrency: number;
  maxTotalDurationMs: number;
  perAgentTimeoutMs: number;
}

export const DEFAULT_MULTI_AGENT_LIMITS: MultiAgentLimits = {
  maxSubagents: 6,
  maxDepth: 2,
  maxConcurrency: 3,
  maxTotalDurationMs: 300_000,
  perAgentTimeoutMs: 120_000,
};

export interface MultiAgentEvent {
  type:
    | "plan"
    | "subtask_start"
    | "subtask_end"
    | "subtask_error"
    | "tool"
    | "consolidate"
    | "cancel"
    | "info";
  taskId: string;
  subtaskId?: string;
  agentId?: string;
  message: string;
  at: string;
}
