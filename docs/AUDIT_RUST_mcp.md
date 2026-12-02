# AUDIT_RUST — src-tauri/src/mcp/mod.rs

**Tamaño:** 10144 bytes, 334 líneas (ls/wc en sesión de auditoría)  
**Compilación:** NO CONFIRMADA (cargo no alcanzó type-check del crate)

## Hallazgos (RIESGO ESTÁTICO — NO CONFIRMADO POR COMPILADOR)

| Línea (aprox.) | Tipo | Descripción | Severidad | Evidencia |
|----------------|------|-------------|-----------|-----------|
| protocolo stdout | Framing | El cliente envía/recibe **una línea JSON por mensaje**. MCP oficial suele usar headers `Content-Length`. Servidores reales pueden no interoperar. | ALTA | `write_line` escribe `line + \n`; reader usa `lines()` |
| 74+ | Seguridad | `start_and_initialize` exige `trusted` y `enabled` | INFORMATIVA | early return si `!req.trusted` |
| 91, 103, 115 | unwrap_or | Uso de `unwrap_or` / `unwrap_or_default` en paths no panicking | BAJA | grep unwrap |
| LiveSession | Recursos | `stop` hace `start_kill` + `wait`; `kill_on_drop(true)` en Command | MEDIA | revisar fugas si stop no se llama |
| rpc loop | Timeout | Bucle con sleep 40ms hasta deadline | INFORMATIVA | timeout_ms param |
| env | Secrets | Comentario indica no loguear secrets; env con KEY/TOKEN aún se puede pasar al child | MEDIA | bloque env en start |

No se listan errores `error[E…]` porque el compilador no analizó este archivo en este entorno.
