# AUDIT_RUST — src-tauri/src/db/mod.rs

**Tamaño:** 29570 bytes, 849 líneas  
**Compilación:** NO CONFIRMADA

## Hallazgos (RIESGO ESTÁTICO — NO CONFIRMADO POR COMPILADOR)

| Tema | Tipo | Descripción | Severidad | Evidencia |
|------|------|-------------|-----------|-----------|
| Tablas | Schema | Existen strings SQL `agent_executions` y `mcp_servers` en el archivo | INFORMATIVA | grep CREATE / agent_executions |
| Mutex | Concurrencia | API basada en `conn.lock()` (patrón típico rusqlite+Mutex) | MEDIA | posibles hold largos si queries lentas |
| CRUD | IPC types | `AgentExecutionRow`, `McpServerRow` con Serialize/Deserialize (según código añadido en v0.1.5) | INFORMATIVA | commands.rs usa estos tipos |

Sin errores de compilador observados sobre este archivo (no se compiló).
