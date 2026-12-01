/**
 * MCP Manager — registry and lifecycle (foundation).
 *
 * Security model:
 * - Servers start disconnected and untrusted
 * - Enabling requires explicit trust
 * - Tools from MCP never get global permissions automatically
 * - Credentials go to keyring keys `mcp:<serverId>:*` (not implemented runtime yet)
 * - Actual process spawn / SSE transport lands when desktop integration is verified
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
  input: Omit<McpServerConfig, "status" | "tools" | "createdAt" | "updatedAt" | "trusted"> & {
    trusted?: boolean;
  }
): Promise<McpServerConfig> {
  const now = new Date().toISOString();
  const server: McpServerConfig = {
    ...input,
    trusted: input.trusted ?? false,
    status: input.enabled && (input.trusted ?? false) ? "disconnected" : "disabled",
    tools: [],
    createdAt: now,
    updatedAt: now,
  };

  if (!server.trusted && server.enabled) {
    server.enabled = false;
    server.status = "disabled";
    server.lastError = "Server must be trusted before enabling";
  }

  localRegistry.set(server.id, server);
  await persistServer(server);
  return server;
}

export async function setMcpTrusted(id: string, trusted: boolean): Promise<McpServerConfig | null> {
  const s = localRegistry.get(id);
  if (!s) return null;
  s.trusted = trusted;
  if (!trusted) {
    s.enabled = false;
    s.status = "disabled";
  }
  s.updatedAt = new Date().toISOString();
  await persistServer(s);
  return s;
}

export async function setMcpEnabled(id: string, enabled: boolean): Promise<McpServerConfig | null> {
  const s = localRegistry.get(id);
  if (!s) return null;
  if (enabled && !s.trusted) {
    s.lastError = "Cannot enable untrusted MCP server";
    s.updatedAt = new Date().toISOString();
    return s;
  }
  s.enabled = enabled;
  s.status = enabled ? "disconnected" : "disabled";
  s.updatedAt = new Date().toISOString();
  await persistServer(s);
  return s;
}

/**
 * Discover tools — placeholder until transport is wired.
 * Returns empty tools and sets status; does not spawn untrusted processes.
 */
export async function discoverMcpTools(id: string): Promise<McpToolSchema[]> {
  const s = localRegistry.get(id);
  if (!s) throw new Error("MCP server not found");
  if (!s.trusted || !s.enabled) {
    throw new Error("Server must be trusted and enabled to discover tools");
  }
  // Real stdio/SSE transport not connected in this foundation layer.
  s.status = "error";
  s.lastError =
    "MCP transport runtime not yet connected. Server is registered; discovery requires desktop MCP bridge.";
  s.updatedAt = new Date().toISOString();
  await persistServer(s);
  return [];
}

export async function removeMcpServer(id: string): Promise<void> {
  localRegistry.delete(id);
  if (isTauri()) {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      await invoke("delete_mcp_server", { id });
    } catch {
      /* ignore */
    }
  }
}

async function persistServer(server: McpServerConfig) {
  if (!isTauri()) {
    try {
      const all = listMcpServersLocal();
      localStorage.setItem("neox:mcp:servers", JSON.stringify(all));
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
    /* offline / not built */
  }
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
