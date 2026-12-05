/**
 * Agent runtime with tool-use loop.
 */
import type {
  AgentDefinition, AgentRun, AgentStep, Message,
  ProviderConfig, SkillDefinition, ExecutionMode,
} from "@/types";
import { sendChatMessage } from "@/core/engine/chatEngine";
import {
  executeTool, formatToolResultsForModel,
  getToolDefinitionsForPrompt, listTools,
} from "@/core/tools/registry";
import {
  DEFAULT_TOOL_LOOP_LIMITS,
  type ToolCallResult, type ToolLoopLimits,
} from "@/core/tools/types";

export interface RunAgentRequest {
  agent: AgentDefinition;
  input: string;
  conversationId: string;
  mode?: ExecutionMode;
  modelId?: string;
  providerId?: string;
  providers: ProviderConfig[];
  skills: SkillDefinition[];
  permissionProfile?: string;
  workspaceRoot?: string;
  allowedRoots?: string[];
  limits?: Partial<ToolLoopLimits>;
  onStep?: (step: AgentStep) => void;
  onStream?: (partial: string) => void;
  onConfirm?: (info: { toolId: string; risk: string; arguments: Record<string, unknown> }) => Promise<boolean>;
  /** Aborts in-flight model HTTP when the user presses Stop */
  signal?: AbortSignal;
}

export interface RunAgentResult {
  run: AgentRun;
  message: Message;
  toolResults: ToolCallResult[];
}

function buildAgentSystemPrompt(agent: AgentDefinition, skills: SkillDefinition[], toolIds: string[]): string {
  const skillBlock = agent.skills.map((sid) => {
    const sk = skills.find((s) => s.id === sid || s.name.toLowerCase() === sid.toLowerCase());
    return sk ? `### Skill: ${sk.name}\n${sk.content}` : null;
  }).filter(Boolean).join("\n\n");
  const toolBlock = getToolDefinitionsForPrompt(toolIds.length > 0 ? toolIds : agent.tools);
  return `${agent.systemPrompt}

## Authorized tools
${toolBlock}

## How to call a tool
\`\`\`tool
{"tool":"TOOL_ID","arguments":{...}}
\`\`\`
Or multiple:
\`\`\`tools
[{"tool":"TOOL_ID","arguments":{...}}]
\`\`\`
Do NOT invent tool results.

${skillBlock ? "## Active skills\n" + skillBlock : ""}
`;
}

interface ParsedToolCall { tool: string; arguments: Record<string, unknown>; }

function parseToolCalls(content: string): ParsedToolCall[] {
  const calls: ParsedToolCall[] = [];
  const multi = content.match(/```tools\s*([\s\S]*?)```/i);
  if (multi) {
    try {
      const arr = JSON.parse(multi[1].trim());
      if (Array.isArray(arr)) {
        for (const item of arr) {
          if (item && typeof item.tool === "string") {
            calls.push({ tool: item.tool, arguments: (item.arguments && typeof item.arguments === "object") ? item.arguments : {} });
          }
        }
      }
    } catch { /* ignore */ }
  }
  const singleRe = /```tool\s*([\s\S]*?)```/gi;
  let m: RegExpExecArray | null;
  while ((m = singleRe.exec(content)) !== null) {
    try {
      const obj = JSON.parse(m[1].trim());
      if (obj && typeof obj.tool === "string") {
        calls.push({ tool: obj.tool, arguments: (obj.arguments && typeof obj.arguments === "object") ? obj.arguments : {} });
      }
    } catch { /* ignore */ }
  }
  return calls;
}

export async function runAgent(req: RunAgentRequest): Promise<RunAgentResult> {
  const startedAt = new Date().toISOString();
  const runId = crypto.randomUUID();
  const limits: ToolLoopLimits = { ...DEFAULT_TOOL_LOOP_LIMITS, ...req.limits };
  const profile = req.permissionProfile || "assisted";
  const workspaceRoot = req.workspaceRoot || "/workspace";
  const steps: AgentStep[] = [];
  const allToolResults: ToolCallResult[] = [];
  const pushStep = (step: Omit<AgentStep, "id" | "timestamp">) => {
    const full: AgentStep = { ...step, id: crypto.randomUUID(), timestamp: new Date().toISOString() };
    steps.push(full);
    req.onStep?.(full);
  };

  pushStep({ type: "think", content: `Agent "${req.agent.name}" started.`, status: "done" });

  const resolvedToolIds = (req.agent.tools || []).map((t) => {
    const byId = listTools().find((d) => d.id === t);
    if (byId) return byId.id;
    const byName = listTools().find((d) => d.name.toLowerCase() === t.toLowerCase());
    return byName?.id || t;
  });

  const systemContent = buildAgentSystemPrompt(req.agent, req.skills, resolvedToolIds);
  const messages: Message[] = [
    { id: crypto.randomUUID(), conversationId: req.conversationId, role: "system", content: systemContent, createdAt: startedAt },
    { id: crypto.randomUUID(), conversationId: req.conversationId, role: "user", content: req.input, createdAt: startedAt },
  ];

  let finalMessage: Message | null = null;
  const loopStart = Date.now();
  let iterations = 0;

  try {
    while (iterations < limits.maxIterations) {
      if (req.signal?.aborted) {
        pushStep({ type: "result", content: "Cancelled by user.", status: "error" });
        finalMessage = {
          id: crypto.randomUUID(),
          conversationId: req.conversationId,
          role: "assistant",
          content: "Generación cancelada.",
          createdAt: new Date().toISOString(),
          agentId: req.agent.id,
        };
        break;
      }
      if (Date.now() - loopStart > limits.maxTotalDurationMs) {
        pushStep({ type: "result", content: "Tool loop exceeded max duration.", status: "error" });
        break;
      }
      iterations++;
      pushStep({ type: "think", content: `Model call (iteration ${iterations})…`, status: "running" });

      const assistantMsg = await sendChatMessage({
        conversationId: req.conversationId,
        messages,
        mode: req.mode || "balanced",
        modelId: req.modelId || req.agent.modelId,
        providerId: req.providerId || req.agent.providerId,
        providers: req.providers,
        onStream: iterations === 1 ? req.onStream : undefined,
        signal: req.signal,
      });
      assistantMsg.agentId = req.agent.id;
      messages.push(assistantMsg);

      const toolCalls = parseToolCalls(assistantMsg.content);
      if (toolCalls.length === 0) {
        finalMessage = assistantMsg;
        pushStep({ type: "result", content: "Final response ready.", status: "done" });
        break;
      }

      const batch = toolCalls.slice(0, limits.maxToolsPerTurn);
      pushStep({ type: "tool", content: `Executing ${batch.length} tool(s)`, status: "running" });
      const batchResults: ToolCallResult[] = [];

      for (const call of batch) {
        const allowed = resolvedToolIds.includes(call.tool) || resolvedToolIds.length === 0;
        if (!allowed && resolvedToolIds.length > 0) {
          batchResults.push({
            callId: crypto.randomUUID(), toolId: call.tool, success: false,
            error: `Not authorized: ${call.tool}`, errorCode: "permission_denied",
            durationMs: 0, summary: `Unauthorized: ${call.tool}`,
          });
          continue;
        }
        if (req.onConfirm) {
          const def = listTools().find((t) => t.id === call.tool);
          if (def && (def.risk === "high" || def.risk === "critical")) {
            const ok = await req.onConfirm({ toolId: call.tool, risk: def.risk, arguments: call.arguments });
            if (!ok) {
              batchResults.push({
                callId: crypto.randomUUID(), toolId: call.tool, success: false,
                error: "User rejected", errorCode: "permission_denied", durationMs: 0, summary: "Rejected",
              });
              continue;
            }
          }
        }
        const result = await executeTool({
          toolId: call.tool, callId: crypto.randomUUID(), arguments: call.arguments,
          permissionProfile: profile, workspaceRoot, allowedRoots: req.allowedRoots,
        });
        batchResults.push(result);
        allToolResults.push(result);
      }

      pushStep({ type: "tool", content: batchResults.map((r) => `${r.toolId}:${r.success?"ok":"fail"}`).join(", "), status: "done" });
      messages.push({
        id: crypto.randomUUID(), conversationId: req.conversationId, role: "user",
        content: `Tool results:\n\n${formatToolResultsForModel(batchResults)}\n\nContinue with a final answer if possible.`,
        createdAt: new Date().toISOString(),
      });
    }

    if (!finalMessage) {
      finalMessage = [...messages].reverse().find((m) => m.role === "assistant") || {
        id: crypto.randomUUID(), conversationId: req.conversationId, role: "assistant" as const,
        content: req.signal?.aborted ? "Cancelled by user." : "Reached tool-loop limits.",
        createdAt: new Date().toISOString(), agentId: req.agent.id,
      };
    }

    const runStatus = req.signal?.aborted ? "cancelled" : "completed";
    return {
      run: {
        id: runId, agentId: req.agent.id, conversationId: req.conversationId, status: runStatus as "completed" | "cancelled",
        input: req.input, output: finalMessage.content, steps, startedAt, finishedAt: new Date().toISOString(),
      },
      message: finalMessage,
      toolResults: allToolResults,
    };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    const cancelled =
      req.signal?.aborted || /cancelad|aborted|AbortError/i.test(error);
    pushStep({
      type: "result",
      content: cancelled ? "Cancelled by user." : `Error: ${error}`,
      status: "error",
    });
    if (cancelled) {
      return {
        run: {
          id: runId,
          agentId: req.agent.id,
          conversationId: req.conversationId,
          status: "cancelled",
          input: req.input,
          output: "Generación cancelada.",
          steps,
          startedAt,
          finishedAt: new Date().toISOString(),
        },
        message: {
          id: crypto.randomUUID(),
          conversationId: req.conversationId,
          role: "assistant",
          content: "Generación cancelada.",
          createdAt: new Date().toISOString(),
          agentId: req.agent.id,
        },
        toolResults: allToolResults,
      };
    }
    throw Object.assign(new Error(error), {
      run: {
        id: runId, agentId: req.agent.id, conversationId: req.conversationId, status: "error" as const,
        input: req.input, steps, startedAt, finishedAt: new Date().toISOString(), error,
      },
      toolResults: allToolResults,
    });
  }
}

export async function planWithMainAgent(opts: {
  input: string; conversationId: string; mainAgent: AgentDefinition;
  availableAgents: AgentDefinition[]; providers: ProviderConfig[];
  skills: SkillDefinition[]; onStream?: (p: string) => void;
}): Promise<{ plan: string; message: Message }> {
  const agentList = opts.availableAgents.filter((a) => a.id !== opts.mainAgent.id)
    .map((a) => `- ${a.name} (${a.id}): ${a.description}`).join("\n");
  const planPrompt = `Create an execution plan.\n\nAgents:\n${agentList}\n\nRequest:\n${opts.input}\n\nNumbered plan only.`;
  const result = await runAgent({
    agent: { ...opts.mainAgent, tools: [] }, input: planPrompt,
    conversationId: opts.conversationId, mode: "reasoning",
    providers: opts.providers, skills: opts.skills, onStream: opts.onStream,
  });
  return { plan: result.message.content, message: result.message };
}
