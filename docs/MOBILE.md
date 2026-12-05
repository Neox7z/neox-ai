# Neox AI — Mobile (Android / iOS)

Neox is primarily a **desktop** Tauri 2 workstation. Mobile builds are an **experimental** track so the same React UI can run on phones with a chat-first experience.

## What works on mobile

| Feature | Android | iOS |
|---------|---------|-----|
| Chat UI (responsive) | Yes (goal) | Yes (goal) |
| Multi-provider API chat | Yes (HTTPS) | Yes (HTTPS) |
| Custom system prompt | Yes | Yes |
| Native terminal / Windows MCP | **No** | **No** |
| Ghidra / driver tools | **No** | **No** |
| Full multi-agent + local SQLite | Partial (platform limits) | Partial |

**iOS** cannot host arbitrary external process MCP servers or a full desktop terminal. Treat mobile as **remote brain + chat**, not as a replacement for the Windows/Linux lab host.

## Configuration in this repo

- Bundle id: `ai.neox.app` (`src-tauri/tauri.conf.json`)
- Android overrides: `src-tauri/tauri.android.conf.json` (`minSdkVersion` 24)
- iOS overrides: `src-tauri/tauri.ios.conf.json` (minimum 14.0)
- UI: `MobileNav` + `md:` breakpoints; main content uses `pt-12 pb-14` on small screens

## Build Android APK (on a dev machine)

Requirements: Linux or macOS, Node 20+, Rust, JDK 17+, Android SDK + NDK.

```bash
git clone https://github.com/Neox7z/neox-ai.git
cd neox-ai
npm install

# One-time: generate the Android Studio project
npx tauri android init

# Debug APK
npx tauri android build --debug
```

APK output is under `src-tauri/gen/android/` (Gradle `outputs/apk/...`).

Install on a device:

1. Enable **Install unknown apps** for your file manager / browser  
2. Copy the APK to the phone and open it  
3. Or: `adb install -r path/to/app-debug.apk`

## CI

Workflow: `.github/workflows/build-mobile.yml`

- Always builds the **frontend** (`dist/`) for mobile-sized layout validation  
- **Attempts** `tauri android init` + APK build when the environment allows  
- Full APK production is more reliable **locally** after `android init` commits `gen/android` (optional, large)

## iOS

Requires **macOS + Xcode**. From the project:

```bash
npx tauri ios init
npx tauri ios build
```

Distribute via TestFlight / sideload tooling you already use. Not covered by Ubuntu CI.

## Preview without a phone build

Open the static mockup: [docs/preview/demo.html](preview/demo.html) (GitHub → Raw / download).

## Security note

Mobile builds still talk to whatever API keys you enter. Prefer OS secure storage when the Tauri plugins are available; do not ship secrets in the APK.
