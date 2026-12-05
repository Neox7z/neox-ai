# Neox AI — Roadmap

**Current:** v0.1.7 — premium UI, PWA, multi-provider (incl. Gemini), MCP hooks, desktop CI matrix.

## Shipped

- GitHub Actions desktop builds (Linux / Windows / macOS)
- PWA on GitHub Pages
- Multi-provider chat + custom system prompt
- Premium SaaS dark UI
- Web API key storage (localStorage) + desktop keyring path
- Lab MCP scripts and authorized lab agents

## Phase 4 — Desktop install & terminal / MCP

- Install Remote Build artifacts on a real PC
- Verify OS keyring keys
- Native terminal tool + permission profiles
- Register and trust MCP servers (`docs/LAB_MCP.md`)
- Windows tools MCP where applicable

## Phase 5 — Local models E2E (Ollama)

- Run Ollama locally; wire provider base URL
- Chat offline / low-latency smoke tests
- Document setup in QUICKSTART

## Phase 6 — v1.0 launch

- Stabilize desktop + PWA parity for chat
- Signed installers where required
- Release notes, tagging **v1.0.0**, public checklist

## Backlog

- Reliable CI APK (`tauri android init` committed)
- iOS distribution path
- Automated E2E (Playwright) against PWA
