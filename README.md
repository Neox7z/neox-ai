# Neox AI

**AI Agent Workstation** — multi-model chat, agents, MCP, premium dark UI.

| | |
|---|---|
| **Version** | **0.1.7** |
| **UI** | Premium SaaS dark (blue → purple) |
| **PWA** | [https://neox7z.github.io/neox-ai/](https://neox7z.github.io/neox-ai/) |
| **Desktop** | Windows · macOS · Linux via GitHub Actions |
| **Stack** | Tauri 2 · React · TypeScript · Rust · SQLite |

## Design

Premium dark shell: deep black background, gradient primary actions, rounded composer, rich code blocks, agent execution cards. Interactive mock:

- [docs/preview/demo.html](docs/preview/demo.html)

Live PWA mirrors the same React UI after each deploy to Pages.

## Download desktop installers

1. Open [Actions → Neox AI Remote Build](https://github.com/Neox7z/neox-ai/actions/workflows/build.yml)
2. Open the latest **green** run on **`main`**
3. Download **Artifacts**:

| Artifact | Platform |
|----------|----------|
| [neox-ai-windows](https://github.com/Neox7z/neox-ai/actions) | Windows `.msi` / `.exe` |
| [neox-ai-macos](https://github.com/Neox7z/neox-ai/actions) | macOS `.dmg` / `.app` |
| [neox-ai-linux](https://github.com/Neox7z/neox-ai/actions) | Linux `.deb` / AppImage |

Or trigger **Run workflow** on `main` if artifacts expired.

## Features

- Multi-provider: Gemini, OpenRouter, DeepSeek, OpenAI, Anthropic, Groq, Ollama, custom
- Friendly errors when a provider has no API key (Settings → Providers)
- Custom system prompt · multi-agent ExecutionPanel · MCP trust-first
- Desktop keyring · PWA localStorage (with security notice)

## Docs

- [docs/QUICKSTART.md](docs/QUICKSTART.md)
- [docs/LAB_MCP.md](docs/LAB_MCP.md)
- [docs/MOBILE.md](docs/MOBILE.md)
- [docs/ROADMAP.md](docs/ROADMAP.md) — Phase 4 desktop · Phase 5 Ollama · Phase 6 v1.0
- [STATUS.md](STATUS.md)

## Develop

```bash
git clone https://github.com/Neox7z/neox-ai.git
cd neox-ai
npm install
npm run tauri dev
```

Node 20+, Rust 1.77+, [Tauri 2 prerequisites](https://v2.tauri.app/start/prerequisites/).

## Security

MCP starts untrusted. Lab tools: authorized use only. You own keys and endpoints.

## License

See [LICENSE](LICENSE).
