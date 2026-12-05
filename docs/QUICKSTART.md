# Neox AI — Quick Start (Providers & System Prompt)

After installing a build from GitHub Actions artifacts, use these steps to connect models.

## Configurando múltiples motores de IA

Neox permite **varios proveedores a la vez**. Cada uno tiene su propio `id`, API key y Base URL. En el chat eliges el modelo (y con él el motor) según la tarea.

Recomendación de configuración simultánea:

| Motor | Preset en la UI | Base URL | API Key |
|-------|-----------------|----------|---------|
| **DeepSeek** | DeepSeek | `https://api.deepseek.com/v1` | Key de pago DeepSeek |
| **OpenRouter** | OpenRouter | `https://openrouter.ai/api/v1` | Key (incluye modelos `:free`) |
| **Ollama** (local) | Ollama (Local) | `http://localhost:11434` (nativo) o `http://localhost:11434/v1` si usas el preset **Custom** OpenAI-compatible | No requiere |

### Pasos para dejar los tres activos

1. Abre **Settings → Providers**.
2. **DeepSeek**
   - Add Provider → preset **DeepSeek**
   - Base URL: `https://api.deepseek.com/v1` (si el campo viene vacío o incompleto, complétalo)
   - Pega tu API key de DeepSeek → **Add Provider**
3. **OpenRouter**
   - Add Provider → preset **OpenRouter**
   - Base URL: `https://openrouter.ai/api/v1`
   - Pega tu API key de OpenRouter → **Add Provider**
   - Para modelos gratis en OpenRouter, usa ids con sufijo `:free` según el catálogo de OpenRouter
4. **Ollama**
   - Instala Ollama y descarga un modelo, por ejemplo:
     ```bash
     ollama pull llama3.2
     ```
   - Add Provider → preset **Ollama (Local)**
   - Base URL por defecto: `http://localhost:11434`
   - Sin API key → **Add Provider**
5. En **Chat**, usa el **selector de modelos**: verás modelos de todos los proveedores habilitados y puedes cambiar por mensaje/tarea.

Las keys se guardan en el **keyring del sistema** (Tauri), no en texto plano del proyecto.

## Opción — Endpoint 100% personalizado

1. Preset **Custom (OpenAI-compatible)**
2. Base URL de tu gateway (debe exponer `/chat/completions` estilo OpenAI)
3. API key si el servidor la exige
4. Ajusta el model id al que exponga tu servidor

## Custom system instructions

1. **Settings → General → Custom system instructions**
2. Texto opcional que se **añade** al system prompt del modo (Fast / Coding / Research / …)
3. Úsalo para estilo técnico, formato de salida o alcance de trabajo **autorizado**
4. La persistencia es automática con los settings de la app

Eres responsable de las instrucciones y de los endpoints que configures. Trabaja solo sobre sistemas y datos para los que tengas autorización.

## Chat

1. Abre **Chat**
2. Elige proveedor/modelo en el selector
3. Opcional: cambia el modo (Fast, Coding, Research, Multi-Agent, …)
4. Envía el mensaje

## Troubleshooting

| Síntoma | Revisar |
|---------|---------|
| “No enabled provider” | Añade al menos un provider y déjalo enabled |
| Error de API key | Vuelve a guardar la key en Providers; el keyring del OS debe estar disponible |
| Connection failed | Base URL, red, o Ollama no está en ejecución |
| Modelo incorrecto | El model id debe existir en ese servidor |
| OpenRouter free | Usa el id exacto del modelo gratuito en el catálogo OR |

## Artifacts

Descarga builds de **Actions** (Linux / Windows / macOS) desde las ramas `main` o `ci/remote-build-setup`.


## PWA / Safari notes

- Gemini and OpenRouter APIs allow browser CORS from the client; no Vite proxy is required for those hosts.
- If a key is restricted by **HTTP referrer** in Google Cloud / AI Studio, Safari may get 400 — create an unrestricted AI Studio key for testing.
- OpenRouter: Base URL `https://openrouter.ai/api/v1`, model id e.g. `meta-llama/llama-3.3-70b-instruct:free`.
