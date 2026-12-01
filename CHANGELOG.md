# Changelog

## [0.1.5] — stabilization notes

### Fixed
- Multi-agent `looksSimple` keyword detection on short prompts
- Async load of executions in AgentsView
- Added safe `scripts/mock-mcp-server.mjs` for MCP protocol tests

### Verified offline
- Mock MCP JSON-RPC cycle
- Trust lifecycle rules
- IPC handler registration consistency

## [0.1.5] — 2026-12-01

### Added
- Execution store → Tauri IPC → SQLite persistence (debounced + terminal flush)
- Recovery of executions on load; interrupted runs marked failed (no auto-resume)
- MCP stdio bridge in Rust (JSON-RPC initialize, tools/list, tools/call)
- IPC: mcp_start, mcp_stop, mcp_list_sessions, mcp_call_tool
- Settings → MCP Servers panel (trust-first UI)

### Changed
- loadExecutionsFromStorage is async and prefers SQLite

### Known limits
- cargo/tauri build blocked in CI sandbox (registry 502)
- MCP process spawn only inside desktop Tauri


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
