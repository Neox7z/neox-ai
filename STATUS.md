# Neox AI — STATUS

**Version:** 0.1.6  
**Status:** **Compiled and Verified**  
**Date:** 2026-12-02  
**Branch:** `main`

## CI / Artifacts

| Platform | CI | Remote Build | Artifacts |
|----------|-----|--------------|-----------|
| Ubuntu | PASS (#4) | PASS (#17) | `.deb` / AppImage |
| Windows | PASS | PASS (#17) | `.msi` / NSIS `.exe` |
| macOS | PASS | PASS (#17) | `.dmg` / `.app` |

Download installers: GitHub → **Actions** → latest green **Neox AI Remote Build** on `main` → **Artifacts**.

## Features in 0.1.6

- Multi-provider chat (DeepSeek, OpenRouter, Ollama, custom OpenAI-compatible, …)
- Custom system instructions (Settings → General)
- Multi-agent coordinator + SQLite execution persistence
- MCP stdio (trust-first) + Settings panel
- **Reverse Engineering Agent** + **Security Lab Agent (Authorized)**
- Lab MCP connectors: `scripts/mcp/neox-binary-triage.mjs`, `neox-ghidra.mjs`, `neox-pcap-triage.mjs`
- Docs: `docs/QUICKSTART.md`, `docs/LAB_MCP.md`

## Phase status

| Phase | Result |
|-------|--------|
| Stabilization / compile | Done (3 OS) |
| Multi-provider + system prompt | Done |
| Lab RE / security agents + MCP | Done (authorized scope) |
| **Next** | Install artifact on a real PC, add API keys, live tests |

## Notes

- No `package-lock.json` yet (CI uses `npm install` when lockfile missing)
- Ghidra / tshark MCP tools require those CLIs installed on the host
- Lab agents are scoped to authorized analysis only
