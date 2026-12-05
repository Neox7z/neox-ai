/**
 * Neox Main multi-agent coordinator.
 *
 * - Simple tasks → single agent (no unnecessary subagents)
 * - Complex tasks → plan + delegate with concurrency limits
 * - Failures are surfaced, never invented
 * - Cancellation propagates
 */

import type {
  AgentDefinition,
  Message,
  ProviderConfig,
  SkillDefinition,
  ExecutionMode,
} from "@/types";
import { runAgent } from "./runtime";
import type {
  AgentTask,
  AgentSubtask,
  DelegationPlan,
  MultiAgentLimits,
  MultiAgentEvent,
} from "./types";
import { DEFAULT_MULTI_AGENT_LIMITS } from "./types";
import { publishAgentEvent } from "./eventBus";
import { upsertExecution, appendEvent, getCancelFlag } from "./executionStore";

export interface CoordinateRequest {
  input: string;
  conversationId: string;
  mainAgent: AgentDefinition;
  agents: AgentDefinition[];
  providers: ProviderConfig[];
  skills: SkillDefinition[];
  permissionProfile?: string;
  workspaceRoot?: string;
  mode?: ExecutionMode;
  limits?: Partial<MultiAgentLimits>;
  onEvent?: (e: MultiAgentEvent) => void;
  onStream?: (partial: string) => void;
  /** Legacy cancel flag (executionStore) */
  signal?: { cancelled: boolean };
  /** Aborts in-flight provider fetches for main + subagents */
  abortSignal?: AbortSignal;
}

export interface CoordinateResult {
  task: AgentTask;
  message: Message;
}

function emit(
  onEvent: CoordinateRequest["onEvent"],
  event: Omit<MultiAgentEvent, "at">
) {
  const full = { ...event, at: new Date().toISOString() };
  onEvent?.(full);
  publishAgentEvent(full);
  appendEvent(event.taskId, full);
}

function isCancelled(signal?: { cancelled: boolean }, abort?: AbortSignal) {
  return !!signal?.cancelled || !!abort?.aborted;
}

/**
 * Heuristic: should we skip multi-agent for trivial requests?
 */
function looksSimple(input: string): boolean {
  const t = input.trim();
  const complexHints =
    /\b(analiza|analyze|refactor|audita|audit|arregla|fix|implementa|implement|proyecto|project|multi|varios|architecture|seguridad|security)\b/i;
  // Keywords force multi-agent planning even on shorter prompts
  if (complexHints.test(t)) return false;
  // Very short, non-keyword prompts stay direct
  if (t.length < 80) return true;
  return true;
}

/**
 * Parse a JSON plan from model output (best-effort).
 */
function parsePlanJson(content: string): DelegationPlan | null {
  const fence = content.match(/```json\s*([\s\S]*?)```/i);
  const raw = fence ? fence[1] : content;
  try {
    const start = raw.indexOf("{");
    const end = raw.lastIndexOf("}");
    if (start < 0 || end < 0) return null;
    const obj = JSON.parse(raw.slice(start, end + 1));
    if (!obj || !Array.isArray(obj.subtasks)) return null;
    return {
      strategy: obj.strategy || "delegate",
      rationale: obj.rationale || "",
      subtasks: obj.subtasks.map((s: any) => ({
        title: String(s.title || "Subtask"),
        instruction: String(s.instruction || s.task || ""),
        assigneeAgentId: String(s.assigneeAgentId || s.agentId || ""),
        dependsOnIndexes: Array.isArray(s.dependsOnIndexes)
          ? s.dependsOnIndexes.map(Number)
          : [],
      })),
    };
  } catch {
    return null;
  }
}

async function planDelegation(
  req: CoordinateRequest,
  limits: MultiAgentLimits
): Promise<DelegationPlan> {
  const agentCatalog = req.agents
    .filter((a) => a.id !== req.mainAgent.id)
    .map((a) => `- id: ${a.id} | ${a.name}: ${a.description}`)
    .join("\n");

  const prompt = `You are the Neox coordinator. Decide how to handle this user request.

User request:
${req.input}

Available specialized agents:
${agentCatalog}

Rules:
- If the task is simple, return strategy "direct" and an empty subtasks array.
- Otherwise pick the minimum necessary agents (max ${limits.maxSubagents}).
- Prefer parallel independent subtasks when possible.
- Output ONLY a JSON object (optionally in a \`\`\`json fence) with this shape:
{
  "strategy": "direct" | "delegate" | "parallel" | "pipeline",
  "rationale": "short reason",
  "subtasks": [
    {
      "title": "...",
      "instruction": "exact instructions for the agent",
      "assigneeAgentId": "coding|research|...",
      "dependsOnIndexes": []
    }
  ]
}`;

  const { message } = await runAgent({
    agent: { ...req.mainAgent, tools: [] },
    input: prompt,
    conversationId: req.conversationId,
    mode: "reasoning",
    providers: req.providers,
    skills: req.skills,
    permissionProfile: req.permissionProfile,
      signal: req.abortSignal,
    });

  const parsed = parsePlanJson(message.content);
  if (parsed) return parsed;

  // Fallback: direct
  return {
    strategy: "direct",
    rationale: "Could not parse structured plan; handling directly.",
    subtasks: [],
  };
}

async function runPool<T>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<void>,
  signal?: { cancelled: boolean },
  abort?: AbortSignal
) {
  let idx = 0;
  const runners: Promise<void>[] = [];
  async function next(): Promise<void> {
    while (idx < items.length) {
      if (isCancelled(signal, abort)) return;
      const i = idx++;
      await worker(items[i], i);
    }
  }
  for (let c = 0; c < Math.min(concurrency, items.length); c++) {
    runners.push(next());
  }
  await Promise.all(runners);
}

/**
 * Main entry: coordinate a user request.
 */
export async function coordinate(req: CoordinateRequest): Promise<CoordinateResult> {
  const limits: MultiAgentLimits = {
    ...DEFAULT_MULTI_AGENT_LIMITS,
    ...req.limits,
  };
  const taskId = crypto.randomUUID();
  const now = new Date().toISOString();

  const task: AgentTask = {
    id: taskId,
    title: req.input.slice(0, 80),
    input: req.input,
    status: "planning",
    subtasks: [],
    coordinatorAgentId: req.mainAgent.id,
    createdAt: now,
    conversationId: req.conversationId,
  };
  upsertExecution(task);
  // Wire cancel flag if not provided
  if (!req.signal) {
    req.signal = getCancelFlag(taskId);
  }

  // --- Simple path ---
  if (looksSimple(req.input)) {
    emit(req.onEvent, {
      type: "info",
      taskId,
      message: "Simple task — running Main Agent directly",
    });
    task.status = "running";
    task.startedAt = new Date().toISOString();
    const { message } = await runAgent({
      agent: req.mainAgent,
      input: req.input,
      conversationId: req.conversationId,
      mode: req.mode,
      providers: req.providers,
      skills: req.skills,
      permissionProfile: req.permissionProfile,
      workspaceRoot: req.workspaceRoot,
      onStream: req.onStream,
      signal: req.abortSignal,
    });
    task.status = "completed";
    task.finishedAt = new Date().toISOString();
    task.finalReport = message.content;
    task.plan = "direct";
    upsertExecution(task);
    return { task, message };
  }

  // --- Plan ---
  if (isCancelled(req.signal, req.abortSignal)) {
    task.status = "cancelled";
    task.finishedAt = new Date().toISOString();
    return {
      task,
      message: {
        id: crypto.randomUUID(),
        conversationId: req.conversationId,
        role: "assistant",
        content: "Task cancelled before planning.",
        createdAt: new Date().toISOString(),
        agentId: req.mainAgent.id,
      },
    };
  }

  task.startedAt = new Date().toISOString();
  const plan = await planDelegation(req, limits);
  task.plan = `${plan.strategy}: ${plan.rationale}`;
  emit(req.onEvent, {
    type: "plan",
    taskId,
    message: `${plan.strategy} — ${plan.rationale} (${plan.subtasks.length} subtasks)`,
  });

  if (plan.strategy === "direct" || plan.subtasks.length === 0) {
    task.status = "running";
    const { message } = await runAgent({
      agent: req.mainAgent,
      input: req.input,
      conversationId: req.conversationId,
      mode: req.mode,
      providers: req.providers,
      skills: req.skills,
      permissionProfile: req.permissionProfile,
      workspaceRoot: req.workspaceRoot,
      onStream: req.onStream,
      signal: req.abortSignal,
    });
    task.status = "completed";
    task.finishedAt = new Date().toISOString();
    task.finalReport = message.content;
    return { task, message };
  }

  // Build subtasks (cap)
  const capped = plan.subtasks.slice(0, limits.maxSubagents);
  task.subtasks = capped.map((s, i) => {
    const agent =
      req.agents.find((a) => a.id === s.assigneeAgentId) ||
      req.agents.find(
        (a) => a.name.toLowerCase() === s.assigneeAgentId.toLowerCase()
      );
    return {
      id: crypto.randomUUID(),
      parentTaskId: taskId,
      title: s.title,
      instruction: s.instruction,
      assigneeAgentId: agent?.id || s.assigneeAgentId,
      status: "pending" as const,
      dependsOn: (s.dependsOnIndexes || [])
        .filter((j) => j >= 0 && j < i)
        .map(() => ""), // filled below
    };
  });
  // Fix dependsOn to ids
  task.subtasks.forEach((st, i) => {
    const deps = capped[i].dependsOnIndexes || [];
    st.dependsOn = deps
      .filter((j) => j >= 0 && j < task.subtasks.length && j !== i)
      .map((j) => task.subtasks[j].id);
  });

  task.status = "running";

  // Execute with dependency awareness + concurrency
  const completed = new Set<string>();
  const failed = new Set<string>();

  const tryRunSubtask = async (st: AgentSubtask) => {
    if (isCancelled(req.signal, req.abortSignal)) {
      st.status = "cancelled";
      return;
    }
    // Wait for deps
    for (const dep of st.dependsOn) {
      if (failed.has(dep)) {
        st.status = "skipped";
        st.error = "Dependency failed";
        return;
      }
    }

    const agent = req.agents.find((a) => a.id === st.assigneeAgentId);
    if (!agent) {
      st.status = "failed";
      st.error = `Unknown agent: ${st.assigneeAgentId}`;
      failed.add(st.id);
      emit(req.onEvent, {
        type: "subtask_error",
        taskId,
        subtaskId: st.id,
        message: st.error,
      });
      return;
    }

    st.status = "running";
    st.startedAt = new Date().toISOString();
    emit(req.onEvent, {
      type: "subtask_start",
      taskId,
      subtaskId: st.id,
      agentId: agent.id,
      message: `${agent.name}: ${st.title}`,
    });

    try {
      const { message, toolResults } = await runAgent({
        agent,
        input: `${st.instruction}\n\nContext from user:\n${req.input}`,
        conversationId: req.conversationId,
        mode: req.mode || "balanced",
        providers: req.providers,
        skills: req.skills,
        permissionProfile: req.permissionProfile,
        workspaceRoot: req.workspaceRoot,
        limits: {
          maxIterations: 6,
          maxTotalDurationMs: limits.perAgentTimeoutMs,
        },
        signal: req.abortSignal,
      });
      st.result = message.content;
      st.toolCalls = toolResults.length;
      st.status = "completed";
      st.finishedAt = new Date().toISOString();
      completed.add(st.id);
      emit(req.onEvent, {
        type: "subtask_end",
        taskId,
        subtaskId: st.id,
        agentId: agent.id,
        message: `Completed (${toolResults.length} tools)`,
      });
    } catch (err) {
      st.status = "failed";
      st.error = err instanceof Error ? err.message : String(err);
      st.finishedAt = new Date().toISOString();
      failed.add(st.id);
      emit(req.onEvent, {
        type: "subtask_error",
        taskId,
        subtaskId: st.id,
        agentId: agent.id,
        message: st.error,
      });
    }
  };

  // Schedule: repeatedly pick ready subtasks
  const pending = () =>
    task.subtasks.filter(
      (s) =>
        s.status === "pending" &&
        s.dependsOn.every((d) => completed.has(d) || failed.has(d))
    );

  while (
    task.subtasks.some((s) => s.status === "pending" || s.status === "running")
  ) {
    if (isCancelled(req.signal, req.abortSignal)) {
      task.subtasks.forEach((s) => {
        if (s.status === "pending" || s.status === "running") s.status = "cancelled";
      });
      task.status = "cancelled";
      emit(req.onEvent, { type: "cancel", taskId, message: "Cancelled" });
      break;
    }
    const ready = pending();
    if (ready.length === 0) {
      // Deadlock or all done
      if (!task.subtasks.some((s) => s.status === "running")) break;
      await new Promise((r) => setTimeout(r, 100));
      continue;
    }
    await runPool(ready, limits.maxConcurrency, (st) => tryRunSubtask(st), req.signal, req.abortSignal);
  }

  // Consolidate — skip if cancelled
  if (isCancelled(req.signal, req.abortSignal)) {
    task.status = "cancelled";
    task.finishedAt = new Date().toISOString();
    for (const s of task.subtasks) {
      if (s.status === "pending" || s.status === "running") s.status = "cancelled";
    }
    emit(req.onEvent, { type: "cancel", taskId, message: "Cancelled before consolidate" });
    upsertExecution(task);
    return {
      task,
      message: {
        id: crypto.randomUUID(),
        conversationId: req.conversationId,
        role: "assistant",
        content: "Task cancelled.",
        createdAt: new Date().toISOString(),
        agentId: req.mainAgent.id,
      },
    };
  }

  emit(req.onEvent, {
    type: "consolidate",
    taskId,
    message: "Consolidating sub-agent results",
  });

  const reportParts = task.subtasks.map((s) => {
    const agent = req.agents.find((a) => a.id === s.assigneeAgentId);
    const name = agent?.name || s.assigneeAgentId;
    if (s.status === "completed") {
      return `### ${name} — ${s.title}\n${s.result || "(empty)"}`;
    }
    return `### ${name} — ${s.title}\nStatus: ${s.status}${s.error ? ` — ${s.error}` : ""}`;
  });

  const consolidatePrompt = `You are Neox Main. Consolidate these specialized agent results into a clear final answer for the user.
Do not invent work that failed. Mention failures honestly.

Original user request:
${req.input}

Agent results:
${reportParts.join("\n\n")}`;

  const { message } = await runAgent({
    agent: { ...req.mainAgent, tools: [] },
    input: consolidatePrompt,
    conversationId: req.conversationId,
    mode: "balanced",
    providers: req.providers,
    skills: req.skills,
    permissionProfile: req.permissionProfile,
    onStream: req.onStream,
      signal: req.abortSignal,
    });

  const anyFailed = task.subtasks.some((s) => s.status === "failed");
  task.status =
    task.status === "cancelled"
      ? "cancelled"
      : anyFailed
        ? "completed" // still deliver partial
        : "completed";
  task.finishedAt = new Date().toISOString();
  task.finalReport = message.content;
  if (anyFailed) {
    task.error = "One or more subtasks failed; report may be partial.";
  }

  return { task, message };
}
