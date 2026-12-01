# Neox AI STATUS — stabilization of v0.1.5

**Version:** 0.1.5 (not bumped)  
**Date:** 2026-12-01  
**Push:** none

## This session

### Fixed
- `looksSimple`: keyword-based complex detection (was skipped under 80 chars)
- `AgentsView`: async `loadExecutionsFromStorage` via `void`
- Added `scripts/mock-mcp-server.mjs` (safe echo MCP)

### Verified (executed)
| Check | Result |
|-------|--------|
| IPC handler alignment | PASS |
| Mock MCP initialize/list/call | PASS |
| MCP trust lifecycle (logic) | PASS |
| Persistence recovery logic | PASS |
| Multi-agent heuristics | PASS |
| npm install / tsc / vite build | incomplete / blocked in env |
| cargo check | blocked (registry 502) |
| In-app Tauri MCP spawn | not run (no tauri dev) |

## Criteria note

Stabilization improved code quality and offline tests. Full frontend/Rust compile remains **environment-blocked**, so version stays **0.1.5**.
