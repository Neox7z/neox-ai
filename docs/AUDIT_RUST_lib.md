# AUDIT_RUST — src-tauri/src/lib.rs

**Tamaño:** 2851 bytes, 83 líneas  
**Compilación:** NO CONFIRMADA

## Hallazgos (RIESGO ESTÁTICO — NO CONFIRMADO POR COMPILADOR)

| Línea | Tipo | Descripción | Severidad | Evidencia |
|-------|------|-------------|-----------|-----------|
| mod mcp / terminal / db / commands | Módulos | Declarados y usados | INFORMATIVA | cat -n lib.rs |
| manage Database, TerminalManager, McpManager | State | Setup registra tres estados | INFORMATIVA | setup closure |
| 82 | expect | `.expect("error while running Neox AI")` en run | BAJA | cat lib.rs |
| rust-version mismatch | Toolchain | Cargo.toml pide 1.77; entorno tiene 1.75.0 | ALTA | cargo --version vs Cargo.toml |

Plugins: shell, dialog, fs, store, os — inicializados en Builder.
