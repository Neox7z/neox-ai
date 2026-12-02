# Neox AI

AI Agent Workstation — multi-model agents, tools, terminal, and MCP.

**Version:** 0.1.6  
**Status:** Compiled and verified on Linux, Windows, and macOS (GitHub Actions)  
**Stack:** Tauri 2, React, TypeScript, Rust, SQLite

## Features

- **Multi-provider chat** — configure DeepSeek, OpenRouter, Ollama, OpenAI, Anthropic, Groq, and **Custom OpenAI-compatible** endpoints at the same time; switch models per task
- **Custom system prompt** — optional user instructions in Settings → General (appended to mode prompts)
- OS keyring for API keys (Tauri)
- SQLite persistence (conversations, agent executions, MCP configs)
- Tool Engine: sandboxed files, SSRF-safe HTTP, workspace terminal
- Multi-agent coordinator (plan, subtasks, cancel, live monitor)
- MCP stdio (trust-first): trust, enable, connect, tools/list, tools/call
- Settings UI for providers, permissions, MCP

## Quick start (providers)

See **[docs/QUICKSTART.md](docs/QUICKSTART.md)** for configuring DeepSeek + OpenRouter + Ollama together.

## Prerequisites

- Node.js 20+
- Rust 1.77+
- [Tauri 2 system dependencies](https://v2.tauri.app/start/prerequisites/)

## Install

```bash
git clone https://github.com/Neox7z/neox-ai.git
cd neox-ai
npm install
npm run tauri dev
```

Frontend-only (no native terminal/MCP processes):

```bash
npm install && npm run dev
```

Or download platform artifacts from **GitHub Actions** (Ubuntu / Windows / macOS).

## MCP test server

Safe mock server (echo tool only):

```bash
node scripts/mock-mcp-server.mjs
```

In **Settings → MCP Servers**, add the absolute path to that script, then: Trust → Enable → Connect.

## Security

- New MCP servers are untrusted and disabled by default
- Interrupted agent runs are not auto-resumed after restart
- Terminal/file tools respect permission profiles and workspace roots
- HTTP tool blocks private/localhost/metadata hosts
- You are responsible for the endpoints and system instructions you configure

## CI

Multi-platform workflow: `.github/workflows/build.yml`  
Triggers: push to `main` / `ci/remote-build-setup`, and `workflow_dispatch`.

## License

See LICENSE.
