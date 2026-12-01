# Neox AI

AI Agent Workstation — multi-model agents, tools, terminal, and MCP.

**Version:** 0.1.5  
**Stack:** Tauri 2, React, TypeScript, Rust, SQLite

## Features

- Multi-provider chat with OS keyring for API keys
- SQLite persistence (conversations, agent executions, MCP configs)
- Tool Engine: sandboxed files, SSRF-safe HTTP, workspace terminal
- Multi-agent coordinator (plan, subtasks, cancel, live monitor)
- MCP stdio (trust-first): trust, enable, connect, tools/list, tools/call
- Settings UI for providers, permissions, MCP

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

## MCP test server

Safe mock server (echo tool only):

```bash
node scripts/mock-mcp-server.mjs
```

In **Settings → MCP Servers**, add:

```text
node /absolute/path/to/neox-ai/scripts/mock-mcp-server.mjs
```

Then: Trust → Enable → Connect. Expect tool `echo`.

## Security

- New MCP servers are untrusted and disabled by default
- Interrupted agent runs are not auto-resumed after restart
- Terminal/file tools respect permission profiles and workspace roots
- HTTP tool blocks private/localhost/metadata hosts

## Known limits (0.1.5)

- Full MCP E2E needs the Tauri desktop app
- Some sandboxes block `cargo` crate downloads (HTTP 502)
- Remote GitHub may lag local commits until explicit sync

## License

See LICENSE.
