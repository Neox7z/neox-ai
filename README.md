# Neox AI

**AI Agent Workstation** — multi-model chat, multi-agent execution, MCP tools, and a premium dark desktop/web UI.

| | |
|---|---|
| **Version** | **0.1.6** |
| **UI** | Premium SaaS dark mode (blue → purple gradient) |
| **Web** | [PWA on GitHub Pages](https://neox7z.github.io/neox-ai/) |
| **Desktop** | Linux · Windows · macOS (Tauri 2 artifacts via Actions) |
| **Stack** | Tauri 2 · React · TypeScript · Rust · SQLite |

## Try it now

| Channel | How |
|---------|-----|
| **PWA (phone / browser)** | Open **https://neox7z.github.io/neox-ai/** → Share → *Add to Home Screen* |
| **Desktop installers** | [Actions → **Neox AI Remote Build**](https://github.com/Neox7z/neox-ai/actions) → latest green run on `main` → Artifacts |

### Desktop artifacts

| Artifact | Contents |
|----------|----------|
| `neox-ai-linux` | `.deb` / AppImage |
| `neox-ai-windows` | `.msi` / NSIS `.exe` |
| `neox-ai-macos` | `.dmg` / `.app` |

Re-run **Neox AI Remote Build** (`workflow_dispatch` or push to `main`) if artifacts expired.

## Features

- **Multi-provider chat** — Google Gemini, OpenRouter, DeepSeek, OpenAI, Anthropic, Groq, Ollama, custom OpenAI-compatible
- **Premium UI** — dark shell, gradient CTAs, rich code blocks, empty-state action cards
- **Custom system prompt** — Settings → General
- **Keys** — OS keyring on desktop; `localStorage` on PWA (with “less secure” notice)
- **SQLite** — conversations, providers, settings (desktop)
- **Multi-agent coordinator** + ExecutionPanel (live statuses)
- **MCP stdio (trust-first)** — lab connectors under `scripts/mcp/`
- **Lab agents** — Reverse Engineering & Security Lab (authorized scope only)
- **Windows MCP tools** — system info, drivers, controlled `run_command` (desktop Windows)

## UI preview

Static interactive mock (also useful offline):

- [docs/preview/demo.html](docs/preview/demo.html)

## Docs

- [docs/QUICKSTART.md](docs/QUICKSTART.md) — multi-engine setup (DeepSeek / OpenRouter / Ollama)
- [docs/LAB_MCP.md](docs/LAB_MCP.md) — register MCP servers
- [docs/MOBILE.md](docs/MOBILE.md) — PWA, Android, iOS notes
- [docs/ROADMAP.md](docs/ROADMAP.md) — next phases
- [STATUS.md](STATUS.md) — build verification status

## Develop from source

```bash
git clone https://github.com/Neox7z/neox-ai.git
cd neox-ai
npm install
npm run tauri dev
```

Requires **Node 20+**, **Rust 1.77+**, and [Tauri 2 prerequisites](https://v2.tauri.app/start/prerequisites/).

CI keeps shipping desktop packages on every push to `main` via **Neox AI Remote Build** (matrix: `ubuntu-latest`, `windows-latest`, `macos-latest`).

## Security

- MCP servers start **untrusted** — Trust → Enable → Connect
- Lab / Windows tools are for **authorized** hosts and data only
- You own endpoints, keys, and system instructions you configure
- PWA key storage is browser-local and weaker than the OS keyring

## License

See [LICENSE](LICENSE).
