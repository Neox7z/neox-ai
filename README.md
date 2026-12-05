# Neox AI

**AI Agent Workstation** — multi-model chat, multi-agent execution, MCP tools, and a premium dark desktop/web UI.

| | |
|---|---|
| **Version** | **0.1.8** (stable desktop) |
| **Desktop** | Windows · macOS · Linux — verified on GitHub Actions |
| **PWA** | [https://neox7z.github.io/neox-ai/](https://neox7z.github.io/neox-ai/) |
| **Mobile** | Android / iOS — **experimental** (see below) |
| **Stack** | Tauri 2 · React · TypeScript · Rust · SQLite |

## Desktop installers (recommended)

1. Open [Actions → Neox AI Remote Build](https://github.com/Neox7z/neox-ai/actions)
2. Open the latest **green** run on **`main`**
3. Download **Artifacts**:

| Artifact | Platform |
|----------|----------|
| `neox-ai-windows` | Windows (`.msi` / `.exe`) |
| `neox-ai-macos` | macOS (`.dmg` / `.app`) |
| `neox-ai-linux` | Linux (`.deb` / AppImage) |

v0.1.8 is the **stable desktop** line: TypeScript, Rust, tests, and Tauri package builds pass on the Remote Build matrix.

## PWA (chat on phone / browser)

- Live: **https://neox7z.github.io/neox-ai/**
- API keys use browser `localStorage` (less secure than the desktop OS keyring).
- Best for chat; native terminal / MCP lab tools need the desktop app.

## Mobile (experimental)

| Target | Status |
|--------|--------|
| **Android** | Experimental CI — may fail on OpenSSL / NDK cross-compile in cloud runners |
| **iOS** | Experimental — needs Mac + Apple Developer signing; not a product build yet |

Treat mobile as preview work until you have a local PC (and Apple account for iOS). Prefer **desktop artifacts** or the **PWA** for real use.

## Features

- Multi-provider chat (Gemini, OpenRouter, DeepSeek, OpenAI, Anthropic, Groq, Ollama, custom)
- Premium SaaS dark UI
- Custom system prompt · multi-agent coordinator + ExecutionPanel
- Stop cancels in-flight HTTP (including multi-agent subagents)
- MCP trust-first · lab scripts under `scripts/mcp/`
- Desktop keyring · SQLite persistence

## Docs

- [docs/QUICKSTART.md](docs/QUICKSTART.md)
- [docs/LAB_MCP.md](docs/LAB_MCP.md)
- [docs/MOBILE.md](docs/MOBILE.md)
- [docs/ROADMAP.md](docs/ROADMAP.md)
- [STATUS.md](STATUS.md)

## Develop

```bash
git clone https://github.com/Neox7z/neox-ai.git
cd neox-ai
npm install --legacy-peer-deps
npm run tauri dev
```

Requires Node 20+, Rust 1.77+, [Tauri 2 prerequisites](https://v2.tauri.app/start/prerequisites/).

## Security

MCP starts untrusted. Lab tools: authorized use only. You own keys and endpoints.

## License

See [LICENSE](LICENSE).
