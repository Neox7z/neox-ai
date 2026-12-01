# Neox AI — STATUS v0.1.5

**Date:** 2026-12-01  
**Workspace:** `/home/workdir/artifacts/neox-ai`  
**Remote:** https://github.com/Neox7z/neox-ai — **NO PUSH**

## Criteria for v0.1.5

| Criterio | Estado |
|----------|--------|
| Persistencia ejecuciones conectada (store → IPC → SQLite) | **Implementado** |
| Recuperación al abrir + interrupted→failed | **Implementado** |
| Multi-agente tests lógicos | **Verificado** |
| Cancelación | **Implementado** |
| MCP stdio bridge Rust | **Implementado** (requiere Tauri runtime) |
| UI MCP en Settings | **Implementado** |
| Build Tauri/cargo en este entorno | **Bloqueado** (registry 502) |
| tsc local | **Bloqueado** (sin binario typescript en node_modules) |

## Persistencia

Flujo: `upsertExecution` / `appendEvent` → debounce 750ms (flush inmediato en estados terminales) → `save_agent_execution` IPC → SQLite.  
Fallback: localStorage.  
Al cargar: SQLite primero; ejecuciones `running`/`planning` se marcan `failed` (no auto-resume).

## MCP stdio

- `src-tauri/src/mcp/mod.rs`: spawn trust-first, JSON-RPC initialize + tools/list + tools/call
- IPC: `mcp_start`, `mcp_stop`, `mcp_list_sessions`, `mcp_call_tool`
- UI: Settings → MCP Servers (trust, enable, connect, test tool)

## Tests ejecutados

```
MULTI_AGENT_LOGIC_PASS (simple/complex/plan/deps)
FOUNDATION (prev): event bus, mcp trust, permissions
cargo check: FAILED — cargo registry HTTP 502
tsc: no local typescript binary
```

## Git

Commits locales previos + cambios v0.1.5 pendientes de commit local (sin push).
