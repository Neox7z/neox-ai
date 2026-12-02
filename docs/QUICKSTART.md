# Neox AI — Quick Start (Providers & System Prompt)

After installing a build from GitHub Actions artifacts, use these steps to connect a model.

## 1. Open Settings → Providers

1. Launch Neox AI.
2. Go to **Settings** → **Providers**.
3. Click **Add Provider**.

## 2. Option A — Local model (Ollama)

1. Install [Ollama](https://ollama.com) and pull a model, e.g.:
   ```bash
   ollama pull llama3.2
   ```
2. In Neox, choose preset **Ollama (Local)**.
3. Base URL (default): `http://localhost:11434`  
   Change it only if Ollama listens elsewhere.
4. No API key is required for local Ollama.
5. Click **Add Provider**, then select the model in the chat model selector.

## 3. Option B — Custom OpenAI-compatible endpoint

Works for gateways and third-party APIs that expose `/v1/chat/completions` (examples: some DeepSeek deployments, OpenRouter-style proxies, self-hosted vLLM/LiteLLM).

1. Choose preset **Custom (OpenAI-compatible)** (or **OpenAI** / **DeepSeek** / **OpenRouter** if you prefer a named preset).
2. Set **Base URL** to your endpoint root, e.g.:
   - DeepSeek official-style: `https://api.deepseek.com`
   - OpenRouter: `https://openrouter.ai/api/v1`
   - Local OpenAI-compatible server: `http://127.0.0.1:8000/v1`
3. Paste your **API Key** (stored in the OS keyring via Tauri, not in plain project files).
4. Add the provider. Ensure at least one model id matches what the server expects (you can adjust models in the provider entry if the UI allows).

## 4. Custom system instructions

1. Go to **Settings** → **General**.
2. Find **Custom system instructions**.
3. Enter text that will be **appended** to Neox’s mode-based system prompt for chat (e.g. preferred technical style, authorized lab scope, output format).
4. Save is automatic with app settings persistence.

You are responsible for the instructions and the endpoints you configure. Use only systems and data you are authorized to work with.

## 5. Chat

1. Open **Chat**.
2. Pick the provider/model in the selector.
3. Optionally set mode (Fast / Coding / Research / …).
4. Send a message.

## Troubleshooting

| Symptom | Check |
|---------|--------|
| “No enabled provider” | Add a provider and ensure it is enabled |
| API key error | Re-add key in Providers; keyring must be available on the OS |
| Connection failed | Base URL, network, CORS (browser-only), or Ollama not running |
| Wrong model name | Model id must exist on the server |

## Artifacts

Download platform builds from the GitHub Actions run artifacts (Linux / Windows / macOS) for the `main` or `ci/remote-build-setup` branch.
