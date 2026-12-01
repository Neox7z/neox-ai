/**
 * Terminal tool — prefers native Rust IPC (Tauri), falls back to not_available in browser.
 */

import type { ToolExecutor, ToolCallRequest, ToolCallResult } from "./types";
import { isTauri } from "@/lib/tauri";

/** Client-side extra guard (backend enforces the real policy) */
const BLOCKED_PATTERNS: RegExp[] = [
  /\brm\s+(-[a-zA-Z]*f|-[a-zA-Z]*r).*[\/~]/i,
  /\bmkfs\b/i,
  /\bdd\s+if=/i,
  /\b:\(\)\s*\{\s*:\s*\|\s*:\s*&\s*\}\s*;/i,
  /\bchmod\s+(-R\s+)?777\b/i,
  /\bcurl\b.*\|\s*(ba)?sh\b/i,
  /\bwget\b.*\|\s*(ba)?sh\b/i,
  /\bshutdown\b/i,
  /\breboot\b/i,
  />\s*\/dev\/sd/i,
];

function isDangerous(command: string): string | null {
  for (const re of BLOCKED_PATTERNS) {
    if (re.test(command)) return `Blocked dangerous pattern: ${re}`;
  }
  return null;
}

export interface NativeTerminalResult {
  process_id: string;
  status: string;
  exit_code: number | null;
  stdout: string;
  stderr: string;
  duration_ms: number;
  timed_out: boolean;
  cancelled: boolean;
  truncated: boolean;
  program: string;
  cwd: string;
  error: string | null;
}

export const terminalTool: ToolExecutor = {
  definition: {
    id: "terminal",
    name: "Terminal",
    description:
      "Execute a program in the authorized workspace. Prefer program+args (no shell). Shell mode only for developer/lab. Requires terminal.execute.",
    version: "1.1.0",
    permissions: ["terminal.execute"],
    risk: "high",
    enabled: true,
    platforms: ["desktop"],
    parameters: {
      program: {
        type: "string",
        description:
          "Executable name (e.g. ls, cargo) OR full shell script if use_shell=true. Optional if command is set.",
        required: false,
      },
      args: {
        type: "array",
        description: "Argument list (ignored if use_shell)",
        required: false,
      },
      use_shell: {
        type: "boolean",
        description: "Run via sh -c (developer/lab only)",
        required: false,
      },
      command: {
        type: "string",
        description: "Legacy: shell command string (maps to use_shell + program)",
        required: false,
      },
      cwd: {
        type: "string",
        description: "Working directory relative to workspace",
        required: false,
      },
      timeout_ms: {
        type: "number",
        description: "Timeout ms (default 30000, max 300000)",
        required: false,
      },
    },
  },

  async execute(req: ToolCallRequest): Promise<ToolCallResult> {
    const callId = req.callId;
    const toolId = "terminal";

    // Legacy support: { command: "ls -la" }
    let program = String(req.arguments.program || "").trim();
    let args = Array.isArray(req.arguments.args)
      ? (req.arguments.args as unknown[]).map(String)
      : [];
    let useShell = Boolean(req.arguments.use_shell);

    if (!program && req.arguments.command) {
      program = String(req.arguments.command).trim();
      useShell = true;
      args = [];
    }

    if (!program) {
      return {
        callId,
        toolId,
        success: false,
        error: "program or command is required",
        errorCode: "validation_error",
        durationMs: 0,
        summary: "terminal: missing program",
      };
    }

    const danger = isDangerous(program + " " + args.join(" "));
    if (danger) {
      return {
        callId,
        toolId,
        success: false,
        error: danger,
        errorCode: "permission_denied",
        durationMs: 0,
        summary: danger,
      };
    }

    if (!isTauri()) {
      return {
        callId,
        toolId,
        success: false,
        error:
          "Native terminal requires the desktop app (Tauri). Browser mode cannot spawn processes.",
        errorCode: "not_available",
        durationMs: 0,
        summary: "Terminal not available in browser",
      };
    }

    try {
      const { invoke } = await import("@tauri-apps/api/core");
      const result = await invoke<NativeTerminalResult>("run_terminal", {
        request: {
          program,
          args,
          use_shell: useShell,
          cwd: req.arguments.cwd ? String(req.arguments.cwd) : null,
          workspace_root: req.workspaceRoot || "/workspace",
          permission_profile: req.permissionProfile,
          timeout_ms: req.arguments.timeout_ms
            ? Number(req.arguments.timeout_ms)
            : req.timeoutMs || 30_000,
          env: null,
        },
      });

      const ok = result.status === "completed" && (result.exit_code === 0 || result.exit_code === null);
      return {
        callId,
        toolId,
        success: result.status === "completed" && result.exit_code === 0,
        output: {
          processId: result.process_id,
          status: result.status,
          exitCode: result.exit_code,
          stdout: result.stdout,
          stderr: result.stderr,
          durationMs: result.duration_ms,
          timedOut: result.timed_out,
          cancelled: result.cancelled,
          truncated: result.truncated,
          cwd: result.cwd,
        },
        error: result.error || undefined,
        errorCode:
          result.status === "timed_out"
            ? "timeout"
            : result.status === "cancelled"
              ? "cancelled"
              : result.status === "completed" && result.exit_code === 0
                ? undefined
                : "internal_error",
        durationMs: result.duration_ms,
        summary:
          result.status === "completed"
            ? `exit ${result.exit_code} (${result.duration_ms}ms)`
            : `${result.status}: ${result.error || ""}`,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return {
        callId,
        toolId,
        success: false,
        error: msg,
        errorCode: "internal_error",
        durationMs: 0,
        summary: `Terminal IPC error: ${msg}`,
      };
    }
  },
};

export async function cancelTerminalProcess(processId: string): Promise<boolean> {
  if (!isTauri()) return false;
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<boolean>("cancel_terminal", { processId });
}

export async function listTerminalProcesses() {
  if (!isTauri()) return [];
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke("list_terminal_processes");
}
