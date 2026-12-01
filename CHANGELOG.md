# Changelog

## [0.1.4] — 2026-12-01

### Added
- Multi-agent ExecutionPanel (plan, subtasks, activity log, cancel, history)
- In-process agent event bus
- Client execution store with cancel flags and localStorage mirror
- SQLite tables: `agent_executions`, `mcp_servers` + CRUD + IPC
- MCP Manager foundation (register, trust, enable, discover stub)
- Local Git repository snapshot of source tree

### Changed
- AgentsView integrates coordinate() for Neox Main and live monitor
- Coordinator publishes events and persists execution snapshots

### Security
- MCP servers require explicit trust before enable
- No silent MCP process spawn in this release

## [0.1.3] — 2026-12-01

- Native Rust terminal manager + IPC
- Multi-agent coordinator (plan, delegate, concurrency, consolidate)
- Tool Engine (file, HTTP, terminal)

## [0.1.0–0.1.2]

- Tauri/React foundation, SQLite, providers, agents UI, Tool Engine
