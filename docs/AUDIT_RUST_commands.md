# AUDIT_RUST — src-tauri/src/commands.rs

**Tamaño:** 14854 bytes, 489 líneas  
**Compilación:** NO CONFIRMADA

## Hallazgos (RIESGO ESTÁTICO — NO CONFIRMADO POR COMPILADOR)

| Tema | Tipo | Descripción | Severidad | Evidencia |
|------|------|-------------|-----------|-----------|
| State alias | Imports | Terminal usa `State as TauriState`; MCP usa `State<'_, McpManager>` — ambos deben resolver al mismo `tauri::State` | MEDIA | líneas ~396-471 |
| mcp_stop args | IPC naming | Rust: `server_id: String`. TS envía `{ serverId: id }`. Tauri 2 suele convertir camelCase→snake_case; **no verificado en runtime** | MEDIA | manager.ts vs commands.rs |
| mcp_call_tool | IPC naming | TS: `serverId`, `timeoutMs`, `arguments`. Rust: `server_id`, `timeout_ms`, `arguments: Value` | MEDIA | firmas en commands.rs 480+ |
| Registro | Handler | Comandos listados en lib.rs invoke_handler incluyen mcp_* y save_agent_execution | INFORMATIVA | lib.rs 67-79 |

## Comandos #[tauri::command] (grep sesión)

Incluye: greet, get_db_path, store/get/delete/has_secret, list/get/save/delete conversation*, messages, providers, settings, memory, run/cancel/list terminal, save/list/get agent_execution, save/list/delete mcp_server, mcp_start/stop/list_sessions/call_tool.
