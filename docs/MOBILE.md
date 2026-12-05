# Neox AI — Mobile (APK · IPA · PWA)

Three ways to use Neox on a phone. **Terminal, Windows MCP, Ghidra, and driver tools stay desktop-only.**

| Path | What you get | Best for |
|------|----------------|----------|
| **PWA** | Installable web app (chat + providers) | iPhone / Android **today** |
| **APK** | Native Android package | Android sideload |
| **IPA** | iOS package | Sideload with AltStore / Sideloadly / Mac |

---

## 1) PWA (recommended while you only have a phone)

After **Deploy PWA (GitHub Pages)** runs green on `main`:

1. On the phone open: **https://neox7z.github.io/neox-ai/**
2. **iPhone (Safari):** Share → **Add to Home Screen**  
3. **Android (Chrome):** Menu → **Install app** / **Add to Home screen**

You get the responsive chat UI and can configure API providers in Settings. No native terminal.

> First time: GitHub → repo **Settings → Pages** → Source **GitHub Actions** (required once).

---

## 2) Android APK

### From GitHub Actions
1. Actions → **Neox AI Mobile (Android)** → latest run  
2. Download artifact **`neox-ai-android-apk`** (if the job produced APKs)  
3. On the phone: allow install from unknown sources → open the `.apk`

### Locally (most reliable APK)
```bash
npm install
npx tauri android init    # once
npx tauri android build --debug
```
Find the APK under `src-tauri/gen/android/**/outputs/**/*.apk`.

CI can only upload an APK after `gen/android` exists (from `tauri android init`). Until that project is generated, CI still uploads **`neox-ai-mobile-web-dist`**.

---

## 3) iOS IPA / app bundle

### From GitHub Actions
1. Actions → **Neox AI Mobile (iOS)** (`macos-latest`)  
2. Download artifact **`neox-ai-ios`** when present  

Unsigned CI builds may need re-signing on a Mac. Install options: **AltStore**, **Sideloadly**, or Xcode on a developer machine.

### Locally (Mac + Xcode)
```bash
npm install
npx tauri ios init
npx tauri ios build
```

---

## Config in repo

- Identifier: `ai.neox.app`
- `src-tauri/tauri.android.conf.json` / `tauri.ios.conf.json`
- PWA: `vite-plugin-pwa` in `vite.config.ts` (manifest + service worker)
- Workflows:
  - `.github/workflows/build-mobile.yml` — Android
  - `.github/workflows/build-ios.yml` — iOS
  - `.github/workflows/deploy-web.yml` — GitHub Pages PWA

## Limits (all mobile paths)

- No Windows tools MCP, no host terminal lab, no Ghidra on device  
- Chat + cloud/local HTTP API providers only  
- You are responsible for API keys entered on the device  
