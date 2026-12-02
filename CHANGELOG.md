# Changelog

## [0.1.5] — Compiled and Verified (2026-12-01)

### CI/CD
- GitHub Actions multi-platform matrix: Linux, Windows, macOS
- Run #9–#10: TypeScript, cargo check, cargo test, frontend build, Tauri build — **all green**
- Artifacts produced for Ubuntu, Windows, and macOS

### Fixed (CI stabilization)
- TypeScript unused locals/imports; Conversation modelId/providerId on create
- SkillDefinition createdAt/updatedAt; vite CSS module declaration
- Rust E0502 borrow in MCP buffer drain; E0507 move in db tests
- npm cache step removed (no package-lock yet); action pin versions

### Added earlier in 0.1.5
- Execution store → SQLite; MCP stdio bridge; MCP Settings panel
- Mock MCP server (`scripts/mock-mcp-server.mjs`)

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
