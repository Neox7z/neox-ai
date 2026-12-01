/**
 * MCP Manager — trust-first registry + stdio bridge via Tauri.
 */

import type { McpServerConfig, McpToolSchema } from "./types";
import { isTauri } from "@/lib/tauri";

const localRegistry = new Map<string, McpServerConfig>();

export function listMcpServersLocal(): McpServerConfig[] {
  return [...localRegistry.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export function getMcpServer(id: string): McpServerConfig | undefined {
  return localRegistry.get(id);
}

export async function registerMcpServer(
  input: Omit<
    McpServerConfig,
    "status" | "tools" | "createdAt" | "updatedAt" | "trusted"
  > & { trusted?: boolean }
): Promise<McpServerConfig> {
  const now = new Date().toISOString();
  const server: McpServerConfig = {
    ...input,
    trusted: input.trusted ?? false,
    status: "disabled",
    tools: [],
    createdAt: now,
    updatedAt: now,
  };
  if (!server.trusted) {
    server.enabled = false;
  }
  localRegistry.set(server.id, server);
  await persistServer(server);
  return server;
}

export async function setMcpTrusted(
  id: string,
  trusted: boolean
): Promise<McpServerConfig | null> {
  const s = localRegistry.get(id);
  if (!s) return null;
  s.trusted = trusted;
  if (!trusted) {
    s.enabled = false;
    s.status = "disabled";
    if (isTauri()) {
      try {
        const { invoke } = await import("@tauri-apps/api/core");
        await invoke("mcp_stop", { serverId: id });
      } catch {
        /* ignore */
      }
    }
  }
  s.updatedAt = new Date().toISOString();
  await persistServer(s);
  return s;
}

export async function setMcpEnabled(
  id: string,
  enabled: boolean
): Promise<McpServerConfig | null> {
  const s = localRegistry.get(id);
  if (!s) return null;
  if (enabled && !s.trusted) {
    s.lastError = "Cannot enable untrusted MCP server";
    s.updatedAt = new Date().toISOString();
    return s;
  }
  s.enabled = enabled;
  if (!enabled) {
    s.status = "disabled";
    if (isTauri()) {
      try {
        const { invoke } = await import("@tauri-apps/api/core");
        await invoke("mcp_stop", { serverId: id });
      } catch {
        /* ignore */
      }
    }
  } else {
    s.status = "disconnected";
  }
  s.updatedAt = new Date().toISOString();
  await persistServer(s);
  return s;
}

/** Start stdio process + initialize + tools/list (Tauri only, trusted only). */
export async function connectMcpServer(id: string): Promise<McpServerConfig> {
  const s = localRegistry.get(id);
  if (!s) throw new Error("MCP server not found");
  if (!s.trusted) throw new Error("Server must be trusted first");
  if (!s.enabled) throw new Error("Server is disabled");
  if (!isTauri()) {
    s.status = "error";
    s.lastError = "MCP stdio requires the desktop app (Tauri)";
    return s;
  }

  s.status = "connecting";
  s.updatedAt = new Date().toISOString();
  notifySoft();

  const { invoke } = await import("@tauri-apps/api/core");
  try {
    const parts = (s.commandOrUrl || "").trim().split(/\s+/);
    const command = parts[0];
    const args = parts.slice(1);
    const info = await invoke<{
      server_id: string;
      status: string;
      tools: Array<{
        name: string;
        description?: string;
        input_schema?: Record<string, unknown>;
      }>;
      error?: string;
    }>("mcp_start", {
      request: {
        server_id: id,
        command,
        args,
        env: s.env || null,
        trusted: true,
        enabled: true,
        cwd: null,
      },
    });

    s.status = info.status === "connected" ? "connected" : "error";
    s.tools = (info.tools || []).map(
      (t): McpToolSchema => ({
        name: t.name,
        description: t.description,
        inputSchema: t.input_schema,
      })
    );
    s.lastError = info.error;
    s.updatedAt = new Date().toISOString();
    await persistServer(s);
    return s;
  } catch (err) {
    s.status = "error";
    s.lastError = err instanceof Error ? err.message : String(err);
    s.updatedAt = new Date().toISOString();
    await persistServer(s);
    return s;
  }
}

export async function disconnectMcpServer(id: string): Promise<void> {
  const s = localRegistry.get(id);
  if (isTauri()) {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      await invoke("mcp_stop", { serverId: id });
    } catch {
      /* ignore */
    }
  }
  if (s) {
    s.status = s.enabled ? "disconnected" : "disabled";
    s.updatedAt = new Date().toISOString();
    await persistServer(s);
  }
}

export async function callMcpTool(
  serverId: string,
  name: string,
  args: Record<string, unknown> = {},
  timeoutMs = 30_000
): Promise<unknown> {
  const s = localRegistry.get(serverId);
  if (!s?.trusted || !s.enabled) {
    throw new Error("Server must be trusted and enabled");
  }
  if (s.status !== "connected") {
    throw new Error("Server is not connected");
  }
  if (!isTauri()) throw new Error("Tauri required");
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke("mcp_call_tool", {
    serverId,
    name,
    arguments: args,
    timeoutMs,
  });
}

export async function discoverMcpTools(id: string): Promise<McpToolSchema[]> {
  const s = await connectMcpServer(id);
  return s.tools;
}

export async function removeMcpServer(id: string): Promise<void> {
  await disconnectMcpServer(id);
  localRegistry.delete(id);
  if (isTauri()) {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      await invoke("delete_mcp_server", { id });
    } catch {
      /* ignore */
    }
  } else {
    try {
      localStorage.setItem(
        "neox:mcp:servers",
        JSON.stringify(listMcpServersLocal())
      );
    } catch {
      /* ignore */
    }
  }
}

async function persistServer(server: McpServerConfig) {
  if (!isTauri()) {
    try {
      localStorage.setItem(
        "neox:mcp:servers",
        JSON.stringify(listMcpServersLocal())
      );
    } catch {
      /* ignore */
    }
    return;
  }
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    await invoke("save_mcp_server", {
      row: {
        id: server.id,
        name: server.name,
        description: server.description ?? null,
        transport: server.transport,
        command_or_url: server.commandOrUrl ?? null,
        env_json: server.env ? JSON.stringify(server.env) : null,
        enabled: server.enabled ? 1 : 0,
        trusted: server.trusted ? 1 : 0,
        status: server.status,
        tools_json: JSON.stringify(server.tools),
        created_at: server.createdAt,
        updated_at: server.updatedAt,
      },
    });
  } catch {
    /* ignore */
  }
}

function notifySoft() {
  /* UI polls listMcpServersLocal */
}

export async function loadMcpServers(): Promise<McpServerConfig[]> {
  if (isTauri()) {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      const rows = await invoke<any[]>("list_mcp_servers");
      localRegistry.clear();
      for (const r of rows || []) {
        const cfg: McpServerConfig = {
          id: r.id,
          name: r.name,
          description: r.description,
          transport: r.transport,
          commandOrUrl: r.command_or_url,
          env: r.env_json ? JSON.parse(r.env_json) : undefined,
          enabled: !!r.enabled,
          trusted: !!r.trusted,
          status: r.status,
          tools: r.tools_json ? JSON.parse(r.tools_json) : [],
          createdAt: r.created_at,
          updatedAt: r.updated_at,
        };
        localRegistry.set(cfg.id, cfg);
      }
      return listMcpServersLocal();
    } catch {
      /* fall through */
    }
  }
  try {
    const raw = localStorage.getItem("neox:mcp:servers");
    if (raw) {
      const arr = JSON.parse(raw) as McpServerConfig[];
      localRegistry.clear();
      for (const s of arr) localRegistry.set(s.id, s);
    }
  } catch {
    /* ignore */
  }
  return listMcpServersLocal();
}
