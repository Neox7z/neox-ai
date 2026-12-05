# Neox AI

AI Agent Workstation — multi-model agents, tools, terminal, and MCP.

**Version:** 0.1.6  
**Status:** Compiled and verified on Linux, Windows, and macOS (GitHub Actions)  
**Stack:** Tauri 2 · React · TypeScript · Rust · SQLite

## Download installers (Artifacts)

1. Open [github.com/Neox7z/neox-ai/actions](https://github.com/Neox7z/neox-ai/actions)
2. Select workflow **Neox AI Remote Build**
3. Open the latest **green** run on branch **`main`**
4. Scroll to **Artifacts** and download for your OS:
   - **neox-ai-linux** — `.deb` / AppImage  
   - **neox-ai-windows** — `.msi` / `.exe`  
   - **neox-ai-macos** — `.dmg` / `.app`  

Artifacts expire after the retention period set on the repo; re-run the workflow if needed.

## Features

- **Multi-provider chat** — DeepSeek, OpenRouter, Ollama, OpenAI, Anthropic, Groq, and custom OpenAI-compatible endpoints at once; switch models per task
- **Custom system prompt** — Settings → General
- OS keyring for API keys
- SQLite persistence (conversations, executions, MCP)
- Tool Engine (files, SSRF-safe HTTP, terminal)
- Multi-agent coordinator + live execution monitor
- MCP stdio (trust-first)
- Lab agents: Reverse Engineering + Security Lab (authorized scope)
- Lab MCP scripts under `scripts/mcp/`

## Docs

- [docs/QUICKSTART.md](docs/QUICKSTART.md) — configure DeepSeek + OpenRouter + Ollama
- [docs/LAB_MCP.md](docs/LAB_MCP.md) — register binary / Ghidra / PCAP MCP servers
- [docs/MOBILE.md](docs/MOBILE.md) — APK, IPA, and PWA (GitHub Pages)
- **PWA (when Pages enabled):** https://neox7z.github.io/neox-ai/

## Develop from source

```bash
git clone https://github.com/Neox7z/neox-ai.git
cd neox-ai
npm install
npm run tauri dev
```

Requires Node 20+, Rust 1.77+, and [Tauri 2 prerequisites](https://v2.tauri.app/start/prerequisites/).

## Security

- MCP servers start untrusted; trust explicitly before connect
- Interrupted agent runs are not auto-resumed
- Lab tools are for **authorized** analysis only
- You are responsible for endpoints, keys, and system instructions you configure

## License

See [LICENSE](LICENSE).
