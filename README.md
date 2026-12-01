# Neox AI

**AI Agent Workstation / AI Harness**

Neox AI is a multiplatform environment that integrates AI models, specialized agents, tools, MCP servers, skills, memory and workflows into a single application.

> Status: **v0.1.1 — Backend integration in progress**  
> Real SQLite persistence, OS keyring for API keys, Tauri IPC commands, and multi-provider chat engine are implemented.  
> Full tool execution, multi-agent runtime, visual workflows and production installers are still pending.

## Features (current)

- **Multi-provider chat** — OpenAI, Anthropic, DeepSeek, Google Gemini, OpenRouter, Groq, Ollama (local)
- **Execution modes** — Fast, Balanced, Reasoning, Coding, Research, Multi-Agent, Local
- **Agent system** — Neox Main Agent + 10 specialized agents (Architect, Coding, Research, Debugging, Code Review, Testing, Security, Automation, Documentation, Data Analysis)
- **Skills system** — Modular, versioned skills assignable to agents
- **Permissions** — Read-only / Assisted / Developer / Lab profiles
- **Modern UI** — Dark-first, responsive, desktop sidebar + mobile navigation
- **Local persistence** — SQLite schema for conversations, agents, memory, usage
- **Secure secrets** — OS keyring integration via Tauri (production path)
- **Tauri 2** — Shared codebase targeting Windows, macOS, Linux, Android and iOS

## Platforms

| Platform     | Status                          |
|--------------|---------------------------------|
| Windows 10/11| Planned (Tauri 2)               |
| macOS        | Planned (Tauri 2)               |
| Linux        | Planned (Tauri 2)               |
| Android      | Architecture ready, build later |
| iOS          | Architecture ready, requires macOS + certificates |

## Quick start (development)

### Prerequisites

- Node.js 20+
- Rust 1.77+ (1.90+ recommended for latest Tauri)
- Platform-specific dependencies for Tauri:  
  https://v2.tauri.app/start/prerequisites/

### Setup

```bash
git clone https://github.com/Neox7z/neox-ai.git
cd neox-ai
npm install
```

### Frontend only (browser)

```bash
npm run dev
```

Open http://localhost:1420

### Full desktop app

```bash
npm run tauri dev
```

### Build

```bash
npm run tauri build
```

Artifacts appear under `src-tauri/target/release/bundle/`.

## Configuration

1. Open **Settings → Providers**
2. Add a provider (OpenAI, Anthropic, DeepSeek, Ollama, …)
3. Paste your API key (stored via OS keyring in the packaged app)
4. Select a model and start chatting

For local models, install [Ollama](https://ollama.com) and pull a model, e.g.:

```bash
ollama pull llama3.2
```

## Architecture (high level)

```
┌─────────────────────────────────────────────────────────┐
│  Frontend (React + TypeScript + Tailwind)               │
│  Chat · Agents · Skills · Workflows · Tasks · Settings  │
└──────────────────────────┬──────────────────────────────┘
                           │ Tauri IPC
┌──────────────────────────▼──────────────────────────────┐
│  Core Engine (Rust)                                     │
│  Providers · Agents · Tools · Skills · Permissions      │
│  Memory · Workflows · MCP · Secure storage              │
└──────────────────────────┬──────────────────────────────┘
                           │
┌──────────────────────────▼──────────────────────────────┐
│  SQLite · OS Keyring · Filesystem · Terminal · Browser  │
└─────────────────────────────────────────────────────────┘
```

## Project structure

```
neox-ai/
├── src/                    # React frontend
│   ├── components/         # UI
│   ├── core/               # Client-side engine & bootstrap
│   ├── stores/             # Zustand state
│   └── types/              # Shared TypeScript types
├── src-tauri/              # Rust backend
│   ├── src/
│   │   ├── commands.rs     # IPC commands
│   │   ├── db/             # SQLite schema & access
│   │   └── lib.rs
│   └── tauri.conf.json
├── skills/                 # Skill definitions (future)
├── docs/                   # Architecture & guides
└── .github/workflows/      # CI / release pipelines
```

## Roadmap (abbreviated)

- [x] Project foundation & UI shell
- [x] Multi-provider chat (OpenAI-compatible, Anthropic, Ollama)
- [x] Agent definitions & skills bootstrap
- [x] Permissions profiles
- [x] SQLite schema
- [ ] Full tool engine (file, terminal, browser, git)
- [ ] MCP client
- [ ] Workflow execution engine
- [ ] Background task persistence
- [ ] Android / iOS builds
- [ ] GitHub Actions release matrix
- [ ] Signed installers & auto-update

## Security

- API keys must never be committed.
- Production builds store secrets in the OS credential store.
- Terminal and file-write tools require explicit permission profiles and confirmations.
- The Technical Lab is intended only for authorized analysis of software you own or have permission to examine.

## License

MIT — see [LICENSE](LICENSE)

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) (to be expanded). Issues and PRs are welcome once the foundation stabilizes.

---

**Neox AI** — built from scratch as an independent project.
