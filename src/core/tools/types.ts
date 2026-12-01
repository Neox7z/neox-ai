/**
 * Neox AI — Tool Engine types
 *
 * Tools are the only way agents interact with the outside world
 * (filesystem, network, terminal). Every execution goes through
 * permission checks and produces a structured result.
 */

export type ToolPermission =
  | "fs.read"
  | "fs.write"
  | "fs.delete"
  | "network.http"
  | "terminal.execute"
  | "git.read"
  | "git.write";

export type ToolRisk = "low" | "medium" | "high" | "critical";

export interface ToolParameter {
  type: "string" | "number" | "boolean" | "object" | "array";
  description: string;
  required?: boolean;
  default?: unknown;
  enum?: string[];
}

export interface ToolDefinition {
  id: string;
  name: string;
  description: string;
  version: string;
  permissions: ToolPermission[];
  risk: ToolRisk;
  /** JSON-schema-like parameter map */
  parameters: Record<string, ToolParameter>;
  enabled: boolean;
  /** Platforms where this tool can run */
  platforms: Array<"desktop" | "mobile" | "browser">;
}

export interface ToolCallRequest {
  toolId: string;
  callId: string;
  arguments: Record<string, unknown>;
  /** Permission profile active for this run */
  permissionProfile: string;
  /** Workspace root — all relative paths resolve under this */
  workspaceRoot?: string;
  /** Allowlist of absolute roots the tool may touch */
  allowedRoots?: string[];
  timeoutMs?: number;
}

export interface ToolCallResult {
  callId: string;
  toolId: string;
  success: boolean;
  output?: unknown;
  error?: string;
  errorCode?:
    | "permission_denied"
    | "validation_error"
    | "not_found"
    | "timeout"
    | "cancelled"
    | "ssrf_blocked"
    | "path_traversal"
    | "not_available"
    | "internal_error";
  durationMs: number;
  /** Human-readable summary for the model */
  summary: string;
}

export interface ToolExecutor {
  definition: ToolDefinition;
  execute(req: ToolCallRequest): Promise<ToolCallResult>;
}

/** Limits for an agent tool-use loop */
export interface ToolLoopLimits {
  maxIterations: number;
  maxToolsPerTurn: number;
  maxTotalDurationMs: number;
  maxResultChars: number;
}

export const DEFAULT_TOOL_LOOP_LIMITS: ToolLoopLimits = {
  maxIterations: 8,
  maxToolsPerTurn: 5,
  maxTotalDurationMs: 120_000,
  maxResultChars: 50_000,
};
