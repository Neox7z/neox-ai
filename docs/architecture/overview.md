# Neox AI — Architecture Overview

## Goals

- Single codebase for desktop (Windows / macOS / Linux) and mobile (Android / iOS) via Tauri 2.
- Clear separation between UI and core engine.
- Extensible providers, agents, tools, skills and workflows.
- Local-first data with optional secure cloud features later.
- Permissioned execution; no unrestricted model access to the host.

## Layers

1. **Presentation** — React + TypeScript + Tailwind  
   Views: Chat, Agents, Skills, Workflows, Tasks, Lab, Settings.

2. **Client engine** — TypeScript  
   Chat routing, mode prompts, temporary key handling for development.

3. **Native core** — Rust (Tauri)  
   Secure storage, SQLite, tool execution, MCP, permissions, process management.

4. **Integrations** — Providers (HTTP), Ollama, future MCP servers, external tools.

## Data

SQLite (WAL) stores conversations, messages, projects, agents, skills, tasks, memory and usage.  
API keys live in the OS keyring (`keyring` crate), never in the database or frontend storage long-term.

## Agents

- **Neox Main Agent** — coordinator.
- Specialized agents receive constrained tools and skills.
- Multi-agent mode is planned to use real delegation and shared context under concurrency limits.

## Mobile constraints

- No multi-window, system tray or desktop terminal.
- File and process access follow platform sandbox rules.
- Updater goes through store channels on mobile.
- The mobile app can act as a full API client and as a remote control for a desktop Neox instance (future).

## Security principles

- Least privilege by default (Assisted profile).
- Explicit confirmation for write / terminal / network under Assisted.
- Lab tools only for authorized analysis.
- No secret material in logs, commits or frontend persistence.
