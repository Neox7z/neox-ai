# Neox AI — STATUS

**Version:** 0.1.5  
**Status:** **Compiled and Verified** (GitHub Actions run #9–#10)  
**Date:** 2026-12-01  
**Branch:** `main`

## CI/CD — Official

| Platform | TypeScript | cargo check | cargo test | Frontend build | Tauri build | Artifacts |
|----------|------------|-------------|------------|----------------|-------------|-----------|
| Linux (ubuntu-latest) | PASS | PASS | PASS | PASS | PASS | yes |
| Windows (windows-latest) | PASS | PASS | PASS | PASS | PASS | yes |
| macOS (macos-latest) | PASS | PASS | PASS | PASS | PASS | yes |

Workflow: `.github/workflows/build.yml` (matrix + `workflow_dispatch`)

## Features

- Multi-provider chat, OS keyring secrets, SQLite persistence
- Tool Engine (files, SSRF-safe HTTP, terminal)
- Multi-agent coordinator, execution store, live UI monitor
- MCP stdio (trust-first) + Settings panel
- Mock MCP server: `scripts/mock-mcp-server.mjs`

## Next (Phase 2)

1. Install and run the app from CI artifacts on a real device
2. Configure a live AI provider / model
3. UI polish and real-world validation

## Notes

- Placeholder icons (`icon.icns` / `icon.ico`) may be empty
- No `package-lock.json` yet (CI uses `npm install`)
- Never commit API keys
