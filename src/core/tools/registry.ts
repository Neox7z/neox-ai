/**
 * Tool Registry — central catalog of available tools.
 */

import type { ToolDefinition, ToolExecutor, ToolCallRequest, ToolCallResult } from "./types";
import { assertPermissions } from "./permissions";
import { fileManagerTool } from "./fileManager";
import { httpClientTool } from "./httpClient";
import { terminalTool } from "./terminal";

const executors = new Map<string, ToolExecutor>();

function register(exec: ToolExecutor) {
  executors.set(exec.definition.id, exec);
}

// Built-in tools
register(fileManagerTool);
register(httpClientTool);
register(terminalTool);

export function listTools(opts?: { enabledOnly?: boolean }): ToolDefinition[] {
  const all = [...executors.values()].map((e) => e.definition);
  if (opts?.enabledOnly) return all.filter((d) => d.enabled);
  return all;
}

export function getTool(id: string): ToolExecutor | undefined {
  return executors.get(id);
}

export function getToolDefinitionsForPrompt(toolIds?: string[]): string {
  const tools = listTools({ enabledOnly: true }).filter(
    (t) => !toolIds || toolIds.includes(t.id) || toolIds.includes(t.name)
  );

  if (tools.length === 0) return "No tools available.";

  return tools
    .map((t) => {
      const params = Object.entries(t.parameters)
        .map(([k, p]) => {
          const req = p.required ? "required" : "optional";
          return `    - ${k} (${p.type}, ${req}): ${p.description}`;
        })
        .join("\n");
      return `- ${t.id}: ${t.description}\n  Risk: ${t.risk}\n  Permissions: ${t.permissions.join(", ")}\n  Parameters:\n${params || "    (none)"}`;
    })
    .join("\n\n");
}

/**
 * Execute a tool with permission checks and timing.
 */
export async function executeTool(req: ToolCallRequest): Promise<ToolCallResult> {
  const start = Date.now();
  const exec = executors.get(req.toolId);

  if (!exec) {
    return {
      callId: req.callId,
      toolId: req.toolId,
      success: false,
      error: `Unknown tool: ${req.toolId}`,
      errorCode: "not_found",
      durationMs: Date.now() - start,
      summary: `Tool "${req.toolId}" does not exist.`,
    };
  }

  if (!exec.definition.enabled) {
    return {
      callId: req.callId,
      toolId: req.toolId,
      success: false,
      error: `Tool disabled: ${req.toolId}`,
      errorCode: "permission_denied",
      durationMs: Date.now() - start,
      summary: `Tool "${req.toolId}" is disabled.`,
    };
  }

  const perm = assertPermissions(
    req.permissionProfile,
    exec.definition.permissions
  );
  if (!perm.ok) {
    return {
      callId: req.callId,
      toolId: req.toolId,
      success: false,
      error: `Missing permissions: ${perm.missing.join(", ")}`,
      errorCode: "permission_denied",
      durationMs: Date.now() - start,
      summary: `Permission denied for ${req.toolId}. Need: ${perm.missing.join(", ")}. Profile: ${req.permissionProfile}.`,
    };
  }

  // Validate required parameters
  for (const [key, schema] of Object.entries(exec.definition.parameters)) {
    if (schema.required && (req.arguments[key] === undefined || req.arguments[key] === null)) {
      return {
        callId: req.callId,
        toolId: req.toolId,
        success: false,
        error: `Missing required parameter: ${key}`,
        errorCode: "validation_error",
        durationMs: Date.now() - start,
        summary: `Invalid arguments for ${req.toolId}: missing "${key}".`,
      };
    }
  }

  try {
    const timeout = req.timeoutMs ?? 30_000;
    const result = await Promise.race([
      exec.execute(req),
      new Promise<ToolCallResult>((_, reject) =>
        setTimeout(() => reject(new Error("timeout")), timeout)
      ),
    ]);
    return { ...result, durationMs: Date.now() - start };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const isTimeout = msg === "timeout";
    return {
      callId: req.callId,
      toolId: req.toolId,
      success: false,
      error: msg,
      errorCode: isTimeout ? "timeout" : "internal_error",
      durationMs: Date.now() - start,
      summary: isTimeout
        ? `Tool ${req.toolId} timed out.`
        : `Tool ${req.toolId} failed: ${msg}`,
    };
  }
}

/** Format tool results for injection back into the model context */
export function formatToolResultsForModel(results: ToolCallResult[]): string {
  return results
    .map((r) => {
      if (r.success) {
        const body =
          typeof r.output === "string"
            ? r.output
            : JSON.stringify(r.output, null, 2);
        const truncated =
          body.length > 12_000
            ? body.slice(0, 12_000) + "\n…[truncated]"
            : body;
        return `<tool_result id="${r.callId}" tool="${r.toolId}" ok="true">\n${truncated}\n</tool_result>`;
      }
      return `<tool_result id="${r.callId}" tool="${r.toolId}" ok="false" error="${r.errorCode || "error"}">\n${r.error || r.summary}\n</tool_result>`;
    })
    .join("\n\n");
}
