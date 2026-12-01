/**
 * File Manager tool — sandboxed filesystem access.
 *
 * In Tauri: uses @tauri-apps/plugin-fs
 * In browser: limited to an in-memory virtual workspace (dev only)
 */

import type { ToolExecutor, ToolCallRequest, ToolCallResult } from "./types";
import { resolveSafePath } from "./permissions";
import { isTauri } from "@/lib/tauri";

/** In-browser virtual FS for development without Tauri */
const virtualFs = new Map<string, string>();

async function tauriRead(path: string): Promise<string> {
  const { readTextFile } = await import("@tauri-apps/plugin-fs");
  return readTextFile(path);
}

async function tauriWrite(path: string, content: string): Promise<void> {
  const { writeTextFile } = await import("@tauri-apps/plugin-fs");
  await writeTextFile(path, content);
}

async function tauriExists(path: string): Promise<boolean> {
  const { exists } = await import("@tauri-apps/plugin-fs");
  return exists(path);
}

async function tauriReadDir(path: string): Promise<Array<{ name: string; isDirectory: boolean }>> {
  const { readDir } = await import("@tauri-apps/plugin-fs");
  const entries = await readDir(path);
  return entries.map((e) => ({
    name: e.name,
    isDirectory: !!e.isDirectory,
  }));
}

async function tauriMkdir(path: string): Promise<void> {
  const { mkdir } = await import("@tauri-apps/plugin-fs");
  await mkdir(path, { recursive: true });
}

async function tauriRemove(path: string): Promise<void> {
  const { remove } = await import("@tauri-apps/plugin-fs");
  await remove(path, { recursive: true });
}

function safeResolve(req: ToolCallRequest, pathArg: string) {
  const root = req.workspaceRoot || "/workspace";
  return resolveSafePath(pathArg, root, req.allowedRoots || []);
}

export const fileManagerTool: ToolExecutor = {
  definition: {
    id: "file_manager",
    name: "File Manager",
    description:
      "Read, write, list, create and search files inside the authorized workspace. Paths are relative to the workspace root unless absolute and within allowed roots.",
    version: "1.0.0",
    permissions: ["fs.read"],  // write/delete gated per-action below
    risk: "medium",
    enabled: true,
    platforms: ["desktop", "browser"],
    parameters: {
      action: {
        type: "string",
        description:
          "One of: read, write, list, mkdir, exists, search_content, delete",
        required: true,
        enum: ["read", "write", "list", "mkdir", "exists", "search_content", "delete"],
      },
      path: {
        type: "string",
        description: "File or directory path relative to workspace (or absolute within allowlist)",
        required: true,
      },
      content: {
        type: "string",
        description: "File content (for write)",
        required: false,
      },
      query: {
        type: "string",
        description: "Text to search inside files (for search_content)",
        required: false,
      },
    },
  },

  async execute(req: ToolCallRequest): Promise<ToolCallResult> {
    const action = String(req.arguments.action || "");
    const pathArg = String(req.arguments.path || "");
    const callId = req.callId;
    const toolId = "file_manager";

    if (!action || !pathArg) {
      return {
        callId,
        toolId,
        success: false,
        error: "action and path are required",
        errorCode: "validation_error",
        durationMs: 0,
        summary: "file_manager: missing action or path",
      };
    }

    // delete requires fs.delete — checked at registry level only if in permissions list;
    // we also gate here for clarity
    if (action === "delete") {
      const { assertPermissions } = await import("./permissions");
      const p = assertPermissions(req.permissionProfile, ["fs.delete"]);
      if (!p.ok) {
        return {
          callId,
          toolId,
          success: false,
          error: "delete requires fs.delete permission",
          errorCode: "permission_denied",
          durationMs: 0,
          summary: "Permission denied: delete",
        };
      }
    }

    const resolved = safeResolve(req, pathArg);
    if (!resolved.ok) {
      return {
        callId,
        toolId,
        success: false,
        error: resolved.error,
        errorCode: "path_traversal",
        durationMs: 0,
        summary: `Path blocked: ${resolved.error}`,
      };
    }
    const path = resolved.path;

    // Per-action permission gates
    if (action === "write" || action === "mkdir") {
      const { assertPermissions } = await import("./permissions");
      const p = assertPermissions(req.permissionProfile, ["fs.write"]);
      if (!p.ok) {
        return {
          callId, toolId, success: false,
          error: "write requires fs.write permission",
          errorCode: "permission_denied", durationMs: 0,
          summary: "Permission denied: write",
        };
      }
    }

    try {
      switch (action) {
        case "read": {
          let content: string;
          if (isTauri()) {
            content = await tauriRead(path);
          } else {
            content = virtualFs.get(path) ?? "";
            if (!virtualFs.has(path)) {
              return {
                callId,
                toolId,
                success: false,
                error: `File not found: ${path}`,
                errorCode: "not_found",
                durationMs: 0,
                summary: `File not found: ${path}`,
              };
            }
          }
          const truncated =
            content.length > 100_000
              ? content.slice(0, 100_000) + "\n…[truncated]"
              : content;
          return {
            callId,
            toolId,
            success: true,
            output: { path, content: truncated, size: content.length },
            durationMs: 0,
            summary: `Read ${path} (${content.length} bytes)`,
          };
        }

        case "write": {
          const content = String(req.arguments.content ?? "");
          if (isTauri()) {
            await tauriWrite(path, content);
          } else {
            virtualFs.set(path, content);
          }
          return {
            callId,
            toolId,
            success: true,
            output: { path, bytesWritten: content.length },
            durationMs: 0,
            summary: `Wrote ${content.length} bytes to ${path}`,
          };
        }

        case "list": {
          let entries: Array<{ name: string; isDirectory: boolean }>;
          if (isTauri()) {
            entries = await tauriReadDir(path);
          } else {
            const prefix = path.endsWith("/") ? path : path + "/";
            const names = new Set<string>();
            for (const key of virtualFs.keys()) {
              if (key.startsWith(prefix)) {
                const rest = key.slice(prefix.length);
                const name = rest.split("/")[0];
                if (name) names.add(name);
              }
            }
            entries = [...names].map((name) => ({
              name,
              isDirectory: [...virtualFs.keys()].some((k) =>
                k.startsWith(prefix + name + "/")
              ),
            }));
          }
          return {
            callId,
            toolId,
            success: true,
            output: { path, entries },
            durationMs: 0,
            summary: `Listed ${entries.length} entries in ${path}`,
          };
        }

        case "mkdir": {
          if (isTauri()) {
            await tauriMkdir(path);
          } else {
            // Virtual FS: mark with trailing sentinel
            if (![...virtualFs.keys()].some((k) => k.startsWith(path))) {
              virtualFs.set(path.replace(/\/$/, "") + "/.keep", "");
            }
          }
          return {
            callId,
            toolId,
            success: true,
            output: { path },
            durationMs: 0,
            summary: `Created directory ${path}`,
          };
        }

        case "exists": {
          let exists: boolean;
          if (isTauri()) {
            exists = await tauriExists(path);
          } else {
            exists =
              virtualFs.has(path) ||
              [...virtualFs.keys()].some((k) => k.startsWith(path + "/"));
          }
          return {
            callId,
            toolId,
            success: true,
            output: { path, exists },
            durationMs: 0,
            summary: exists ? `${path} exists` : `${path} does not exist`,
          };
        }

        case "search_content": {
          const query = String(req.arguments.query || "");
          if (!query) {
            return {
              callId,
              toolId,
              success: false,
              error: "query required for search_content",
              errorCode: "validation_error",
              durationMs: 0,
              summary: "search_content requires query",
            };
          }
          // Browser: search virtual FS only under path prefix
          const matches: Array<{ path: string; line: number; text: string }> = [];
          if (!isTauri()) {
            for (const [fp, content] of virtualFs) {
              if (!fp.startsWith(path) && fp !== path) continue;
              const lines = content.split("\n");
              lines.forEach((line, i) => {
                if (line.includes(query) && matches.length < 50) {
                  matches.push({ path: fp, line: i + 1, text: line.slice(0, 200) });
                }
              });
            }
          } else {
            // Tauri: read single file if path is a file; full recursive search is deferred
            try {
              const content = await tauriRead(path);
              content.split("\n").forEach((line, i) => {
                if (line.includes(query) && matches.length < 50) {
                  matches.push({ path, line: i + 1, text: line.slice(0, 200) });
                }
              });
            } catch {
              return {
                callId,
                toolId,
                success: false,
                error: `Cannot search ${path} (is it a file?)`,
                errorCode: "not_found",
                durationMs: 0,
                summary: `search_content failed for ${path}`,
              };
            }
          }
          return {
            callId,
            toolId,
            success: true,
            output: { query, matches },
            durationMs: 0,
            summary: `Found ${matches.length} match(es) for "${query}"`,
          };
        }

        case "delete": {
          if (isTauri()) {
            await tauriRemove(path);
          } else {
            for (const key of [...virtualFs.keys()]) {
              if (key === path || key.startsWith(path + "/")) {
                virtualFs.delete(key);
              }
            }
          }
          return {
            callId,
            toolId,
            success: true,
            output: { path, deleted: true },
            durationMs: 0,
            summary: `Deleted ${path}`,
          };
        }

        default:
          return {
            callId,
            toolId,
            success: false,
            error: `Unknown action: ${action}`,
            errorCode: "validation_error",
            durationMs: 0,
            summary: `Unknown file_manager action: ${action}`,
          };
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return {
        callId,
        toolId,
        success: false,
        error: msg,
        errorCode: "internal_error",
        durationMs: 0,
        summary: `file_manager error: ${msg}`,
      };
    }
  },
};

/** Test helper: seed virtual FS in browser mode */
export function __seedVirtualFile(path: string, content: string) {
  virtualFs.set(path, content);
}

export function __clearVirtualFs() {
  virtualFs.clear();
}
