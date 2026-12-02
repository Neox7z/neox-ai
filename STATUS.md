# Neox AI — STATUS

**Version:** 0.1.5  
**Date:** 2026-12-01  
**Branch:** `ci/remote-build-setup`

## CI/CD

| Item | Status |
|------|--------|
| GitHub Actions workflow | Configured (`.github/workflows/build.yml`) |
| TypeScript check | **PASS** (run #9) |
| Rust `cargo check` | **PASS** (run #9) |
| Rust tests | **PASS** (run #9) |
| Frontend build | **PASS** (run #9) |
| Tauri build (Linux) | **PASS** (run #9) |
| Multi-platform matrix | Linux + Windows + macOS (enabled) |

GitHub Actions is the source of truth for compilation. The project **v0.1.5** has compiled successfully end-to-end on `ubuntu-latest`.

## Features in tree

- Multi-provider chat, keyring secrets, SQLite persistence
- Tool Engine (files, HTTP SSRF-safe, terminal)
- Multi-agent coordinator + execution store + UI monitor
- MCP stdio bridge (trust-first) + Settings MCP panel
- Mock MCP server for protocol tests (`scripts/mock-mcp-server.mjs`)

## Known notes

- Icons `icon.icns` / `icon.ico` may be empty placeholders
- No `package-lock.json` yet (CI uses `npm install`)
- API keys must never be committed; use OS keyring at runtime

## Next priorities

1. Download multi-OS artifacts from Actions once matrix runs complete
2. Optional: generate and commit `package-lock.json`
3. Merge `ci/remote-build-setup` → `main` when authorized
