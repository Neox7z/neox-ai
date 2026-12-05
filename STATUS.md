# Neox AI — STATUS

**Version:** 0.1.7  
**Branch:** `main`  
**Date:** 2026-12-05

## Critical fix (this update)

- **`package-lock.json` regenerated** against `https://registry.npmjs.org/` (removed private Box proxy `http://35.245.43.102/npm/`).
- Project **`.npmrc`** pins public registry so local/CI installs do not re-poison the lockfile.
- **Multi-agent cancel:** `AbortSignal` propagates from Chat Stop → `coordinate({ abortSignal })` → every `runAgent` → `sendChatMessage` / `fetch`.

## Verified in this environment (Box)

| Check | Result |
|-------|--------|
| `grep -c 35.245 package-lock.json` | **0** |
| Lockfile `resolved` hosts | `registry.npmjs.org` only |
| Local full `npm ci` / `npm run build` | **Not completed here** — Box npm is slow/killed (timeout/OOM). **CI on GitHub is the authoritative runner.** |

## CI expectations

- Desktop **Neox AI Remote Build** + **CI** on `main` should run `npm ci` successfully with the cleaned lockfile.
- **Android / iOS** mobile workflows: still **experimental**. They fail hard when `tauri android/ios init` has not produced `gen/` (no `continue-on-error` to hide failures). OpenSSL env vars added for Android; full APK/IPA still need valid gen projects / signing.

## Features already in tree

- Transactional `save_conversation_full`
- Chat Stop → AbortController
- Multi-agent mode → real `coordinator` + ExecutionPanel
- ESLint configs + lockfile committed
- CSP non-null in `tauri.conf.json`
- PWA + multi-provider (Gemini native, OpenRouter URL fixed)

## Next

Watch Actions after this push. If `npm ci` is green, re-run Remote Build for desktop artifacts.
