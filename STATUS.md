# Neox AI — STATUS v0.1.4

**Date:** 2026-12-01  
**Workspace:** `/home/workdir/artifacts/neox-ai`  
**Remote:** https://github.com/Neox7z/neox-ai (**no push**)

## Summary

Local Git initialized and committed (v0.1.3 snapshot). v0.1.4 adds multi-agent UI monitor, event bus, execution store, SQLite schemas for executions + MCP, and MCP Manager foundation (trust-first, no silent spawn).

## Implemented (v0.1.4)

| Area | Status | Notes |
|------|--------|-------|
| Local Git | Done | `git init`, snapshot commit of source (no secrets) |
| Event bus | Done | `publishAgentEvent` / `subscribeAgentEvents` |
| Execution store | Done | In-memory + localStorage; cancel flags |
| ExecutionPanel UI | Done | Plan, subtasks, activity, cancel, history |
| AgentsView | Done | Main → coordinate; monitor panel |
| SQLite agent_executions | Schema + CRUD | IPC registered |
| SQLite mcp_servers | Schema + CRUD | IPC registered |
| MCP Manager | Foundation | Register, trust, enable gates; no transport spawn |
| Coordinator events | Wired | emit → bus + store |

## Tests run this session

```
FOUNDATION_LOGIC_PASS
  event_bus true
  mcp_untrusted true
  mcp_block_enable true
  simple_short true
  complex_analyze true
```

Not run: full Tauri compile, MCP process spawn, multi-agent e2e with live models.

## Security

- MCP servers default untrusted; cannot enable without trust
- Discover refuses untrusted/disabled
- No automatic global tool permissions for MCP
- Gitignore covers .env, keys, db files

## Git

- Local branch `main` with at least one commit (v0.1.3 foundation)
- No remote push
- Remote still incomplete vs local

## Next

1. Push/sync when authorized
2. Wire ExecutionPanel to SQLite IPC
3. MCP stdio transport in Rust (spawn only trusted)
4. Live model e2e multi-agent
