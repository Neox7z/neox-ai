import { useEffect, useState } from "react";
import {
  listMcpServersLocal,
  loadMcpServers,
  registerMcpServer,
  setMcpTrusted,
  setMcpEnabled,
  connectMcpServer,
  disconnectMcpServer,
  removeMcpServer,
  callMcpTool,
} from "@/core/mcp/manager";
import type { McpServerConfig } from "@/core/mcp/types";
import { Plus, Shield, ShieldOff, Plug, Unplug, Trash2, Loader2 } from "lucide-react";

export function McpPanel() {
  const [servers, setServers] = useState<McpServerConfig[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [command, setCommand] = useState("");

  const refresh = async () => {
    await loadMcpServers();
    setServers(listMcpServersLocal());
  };

  useEffect(() => {
    void refresh();
  }, []);

  const add = async () => {
    if (!name.trim() || !command.trim()) {
      setError("Name and command are required");
      return;
    }
    setError(null);
    await registerMcpServer({
      id: crypto.randomUUID(),
      name: name.trim(),
      transport: "stdio",
      commandOrUrl: command.trim(),
      enabled: false,
      description: "User-configured MCP stdio server",
    });
    setName("");
    setCommand("");
    await refresh();
  };

  const act = async (id: string, fn: () => Promise<unknown>) => {
    setBusy(id);
    setError(null);
    try {
      await fn();
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-sm font-semibold text-surface-100">MCP Servers</h3>
        <p className="text-xs text-surface-400">
          Trust-first: new servers are disabled until you explicitly trust them. Stdio transport
          requires the desktop app.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-red-900/50 bg-red-950/30 px-3 py-2 text-xs text-red-300">
          {error}
        </div>
      )}

      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          className="neox-input flex-1 text-sm"
          placeholder="Server name"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <input
          className="neox-input flex-[2] text-sm font-mono"
          placeholder="Command e.g. npx -y @modelcontextprotocol/server-filesystem /tmp"
          value={command}
          onChange={(e) => setCommand(e.target.value)}
        />
        <button type="button" className="neox-btn-primary flex items-center gap-1 text-sm" onClick={add}>
          <Plus className="h-4 w-4" /> Add
        </button>
      </div>

      <ul className="space-y-3">
        {servers.length === 0 && (
          <li className="text-xs text-surface-500">No MCP servers configured.</li>
        )}
        {servers.map((s) => (
          <li
            key={s.id}
            className="rounded-xl border border-surface-800 bg-surface-900/50 p-3 space-y-2"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-medium text-surface-100">{s.name}</div>
                <div className="font-mono text-[11px] text-surface-500">{s.commandOrUrl}</div>
                <div className="mt-1 text-xs text-surface-400">
                  status: <span className="text-surface-200">{s.status}</span>
                  {s.trusted ? " · trusted" : " · untrusted"}
                  {s.enabled ? " · enabled" : " · disabled"}
                  {s.tools.length ? ` · ${s.tools.length} tools` : ""}
                </div>
                {s.lastError && (
                  <div className="mt-1 text-xs text-amber-400">{s.lastError}</div>
                )}
              </div>
              <div className="flex flex-wrap gap-1">
                <button
                  type="button"
                  className="neox-btn-ghost p-1.5"
                  title={s.trusted ? "Revoke trust" : "Trust"}
                  disabled={busy === s.id}
                  onClick={() => act(s.id, () => setMcpTrusted(s.id, !s.trusted))}
                >
                  {s.trusted ? (
                    <Shield className="h-4 w-4 text-emerald-400" />
                  ) : (
                    <ShieldOff className="h-4 w-4 text-surface-400" />
                  )}
                </button>
                <button
                  type="button"
                  className="neox-btn-ghost p-1.5 text-xs"
                  disabled={busy === s.id || !s.trusted}
                  onClick={() => act(s.id, () => setMcpEnabled(s.id, !s.enabled))}
                >
                  {s.enabled ? "Disable" : "Enable"}
                </button>
                {s.status === "connected" ? (
                  <button
                    type="button"
                    className="neox-btn-ghost p-1.5"
                    disabled={busy === s.id}
                    onClick={() => act(s.id, () => disconnectMcpServer(s.id))}
                  >
                    <Unplug className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    className="neox-btn-ghost p-1.5"
                    disabled={busy === s.id || !s.trusted || !s.enabled}
                    onClick={() => act(s.id, () => connectMcpServer(s.id))}
                  >
                    {busy === s.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Plug className="h-4 w-4" />
                    )}
                  </button>
                )}
                <button
                  type="button"
                  className="neox-btn-ghost p-1.5 text-red-400"
                  disabled={busy === s.id}
                  onClick={() => act(s.id, () => removeMcpServer(s.id))}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
            {s.tools.length > 0 && (
              <div className="border-t border-surface-800 pt-2">
                <div className="text-[11px] font-semibold uppercase text-surface-500 mb-1">
                  Tools
                </div>
                <ul className="space-y-1">
                  {s.tools.map((t) => (
                    <li key={t.name} className="flex items-center justify-between text-xs">
                      <span className="text-surface-300">
                        {t.name}
                        {t.description ? (
                          <span className="text-surface-500"> — {t.description}</span>
                        ) : null}
                      </span>
                      <button
                        type="button"
                        className="neox-btn-ghost text-[11px]"
                        disabled={s.status !== "connected" || busy === s.id}
                        onClick={() =>
                          act(s.id, async () => {
                            const result = await callMcpTool(s.id, t.name, {});
                            setError(`Tool ${t.name} result: ${JSON.stringify(result).slice(0, 200)}`);
                          })
                        }
                      >
                        Test
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
