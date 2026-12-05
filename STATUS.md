# Neox AI — STATUS

**Version:** 0.1.7  
**Branch:** `main`  
**Date:** 2026-12-05

## CI unblock (this update)

- Workflows use **`npm install --legacy-peer-deps`** instead of strict `npm ci` (avoids lockfile desync / poisoned registry failures).
- `package-lock.json` regenerated against **registry.npmjs.org** (0 private IPs).
- `.npmrc` pins public registry.

## Multi-agent cancel

- `runAgent` returns **`status: "cancelled"`** when AbortSignal aborts (not `"completed"`).
- `callOllama` respects AbortSignal.
- Coordinator **skips consolidate** when cancelled.

## Local Box

Full `npm ci` / install may still be slow or OOM here. GitHub Actions is the source of truth after this push.

## Mobile

Android/iOS remain experimental; failures are real (no continue-on-error).
