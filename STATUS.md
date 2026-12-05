# Neox AI — STATUS

**Version:** **0.1.8**  
**Branch:** `main`  
**Status:** **Stable for desktop** (Windows / macOS / Linux)

## Verified (GitHub Actions)

| Pipeline | Result |
|----------|--------|
| CI | Green (e.g. #25) |
| Deploy PWA | Green (e.g. #17) |
| Remote Build (desktop matrix) | Green (e.g. #38) — installers generated |

Desktop installers: download **Artifacts** from the latest green **Neox AI Remote Build** on `main`.

## Channels

| Channel | Status |
|---------|--------|
| **Desktop** (Win/Mac/Linux) | **Stable v0.1.8** |
| **PWA** | Live — https://neox7z.github.io/neox-ai/ |
| **Android** | **Experimental** — cloud OpenSSL/NDK issues; not a release target yet |
| **iOS** | **Experimental** — requires local Mac + Apple Developer signing |

## Notes

- Lockfile / registry issues unblocked; workflows use `npm install --legacy-peer-deps`.
- Mobile CI failures are environment limits, not a reason to block desktop installs.
- Next user step: install a desktop artifact on a real PC and connect providers / MCP as needed.

## Phase

Web/desktop stabilization phase closed for v0.1.8. Further work is optional (local mobile, lab MCP on-host, Ollama E2E).
