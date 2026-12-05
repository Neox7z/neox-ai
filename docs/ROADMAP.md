# Neox AI — Roadmap

Current release: **v0.1.6** (desktop CI matrix + PWA + premium UI + multi-provider + MCP lab hooks).

## Done (through v0.1.6)

- Stabilization on GitHub Actions (TypeScript, Rust, Tauri build)
- Multi-platform Remote Build (Linux / Windows / macOS artifacts)
- Multi-provider engine (including Gemini OpenAI-compatible endpoint)
- Custom system prompt + multi-agent coordinator
- Premium SaaS dark UI
- PWA on GitHub Pages (chat-first; web key storage)
- Lab MCP scripts + authorized RE / security lab agents
- Windows tools MCP (desktop)

## Phase 5 — Desktop install & real terminal

- Install latest **Remote Build** artifact on a real PC (Windows preferred for lab tools)
- Verify OS keyring for API keys
- Exercise native terminal tool and permission profiles
- Smoke-test multi-agent run with ExecutionPanel on desktop

## Phase 6 — Reversing MCP on a lab host

- Register `neox-binary-triage`, optional Ghidra / PCAP servers (`docs/LAB_MCP.md`)
- Trust-first connect from Settings → MCP
- Run Reverse Engineering agent only on **authorized** samples
- Capture notes / limitations of headless bridges

## Phase 7 — Local models (Ollama) E2E

- Install Ollama and pull a small model
- Provider: `http://localhost:11434/v1` (or native Ollama path)
- Compare latency / quality vs cloud providers
- Document offline-capable chat path in QUICKSTART

## Later (backlog)

- Commit `tauri android init` project for reliable CI APKs
- Signed iOS distribution path
- Deeper code-highlight themes / themes switcher
- E2E automated tests (Playwright) against PWA

---

Phases may slip based on hardware availability (PC for Phase 5–6). PWA remains the day-to-day chat surface until desktop is installed.
