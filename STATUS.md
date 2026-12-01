# Neox AI — STATUS

**Local version:** v0.1.3  
**Date:** 2026-12-01  
**Repo:** https://github.com/Neox7z/neox-ai (remoto incompleto; **no push** en esta sesión)

## Estado real

| Área | Estado |
|------|--------|
| Tool Engine (TS) | Implementado y verificado (tsx) |
| Terminal nativa Rust | Implementado (`src-tauri/src/terminal/mod.rs` + IPC) |
| Terminal TS bridge | Usa `run_terminal` IPC; browser → not_available |
| Multi-agente | Implementado (`coordinator.ts`) — plan + delegación + consolidación |
| UI Agents | Main Agent usa `coordinate`; otros `runAgent` |
| GitHub sync | Pendiente de autorización |
| Git local | Workspace no es repo git |

## Implementado en v0.1.3

### Terminal nativa (Rust)
- `TerminalManager` con registro de procesos activos
- `run` / `cancel` / `list_active`
- Preferencia argv (program + args) vs shell (`use_shell`, solo developer/lab)
- Workspace cwd enforcement
- Timeout, cancel, límites de salida
- Bloqueo de binarios y patrones peligrosos
- Perfiles: read-only denegado; assisted sin shell; developer/lab con shell
- Env filtrado (no hereda secrets)
- IPC: `run_terminal`, `cancel_terminal`, `list_terminal_processes`

### Multi-agente
- Tipos: Task, Subtask, DelegationPlan, events
- `coordinate()`: simple → direct; complejo → plan JSON → subagentes
- Concurrencia limitada, dependencias, cancelación
- Fallos no se inventan; consolidación honesta
- Profundidad/cantidad limitadas

## Tests ejecutados

```
tsx tool engine (prev): PASS
tsx terminal client:
  rm -rf / → permission_denied PASS
  echo in browser → not_available PASS
  read-only → permission_denied PASS
rustc logic (path_under, dangerous): PASS
cargo/tauri e2e terminal: NO ejecutado (entorno sin build Tauri completo)
multi-agente e2e con modelo: NO (requiere API key + app)
```

## Archivos nuevos
- src-tauri/src/terminal/mod.rs
- src/core/agents/types.ts
- src/core/agents/coordinator.ts

## Archivos modificados
- src-tauri/src/lib.rs
- src-tauri/src/commands.rs
- src/core/tools/terminal.ts
- src/lib/tauri.ts
- src/components/agents/AgentsView.tsx
- STATUS.md

## Limitaciones
- Ejecución real de procesos solo dentro de la app Tauri desktop
- Multi-agente plan depende del modelo; fallback a direct si JSON inválido
- Sin push a GitHub
- cargo test del crate completo no corrido aquí

## Riesgos pendientes
- Shell mode sigue siendo potente en developer/lab — revisar allowlists de binarios
- Consolidación multi-agente consume tokens extra
- Cancelación cooperativa (flag); kill best-effort

## Próxima prioridad
1. Sync a GitHub (con autorización)
2. UI de plan/subtasks en tiempo real
3. Tests de integración Tauri terminal en máquina de desarrollo
4. MCP Manager
