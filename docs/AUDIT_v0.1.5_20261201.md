# Auditoría v0.1.5 — 2026-12-01

Documento de diagnóstico únicamente. No modifica código fuente.

## 1. Estado del entorno

| Item | Evidencia |
|------|-----------|
| Node | `v24.15.0` (exit 0) |
| npm | `11.12.1` (exit 0) |
| Cargo | `cargo 1.75.0` (exit 0) |
| Rustc | `rustc 1.75.0 (82e1608df 2023-12-21)` (exit 0) |
| Cargo.toml rust-version | declara `1.77` (archivo `src-tauri/Cargo.toml`) |
| HTTP crates.io index | `200` (`curl ... https://index.crates.io/config.json`) |
| HTTP crates.io web | `403` |
| HTTP npmjs | `200` |
| HTTP GitHub | `200` |
| webkit2gtk-4.1 | MISSING |
| gtk3 | MISSING |
| cargo-tauri | NOT INSTALLED |
| node_modules/.bin/tsc | `No such file or directory` (exit 2) |
| ~/.cargo/registry al inicio | `No such file or directory` (exit 2) |
| Git inicial | `nothing to commit, working tree clean` en `6288e83` |

## 2. Compilación Rust

### 2.1 Normal (`cargo check --manifest-path src-tauri/Cargo.toml`)
- Código de salida: **101**
- Resultado: **FALLÓ POR RED / TOOLCHAIN** (no se alcanzó compilación del código del proyecto)
- Error literal relevante:

```
error: failed to download replaced source registry `crates-io`

Caused by:
  failed to parse manifest at `/root/.cargo/registry/src/35.245.43.102-6d346d8b9e12d881/digest-0.11.3/Cargo.toml`

Caused by:
  feature `edition2024` is required

  The package requires the Cargo feature called `edition2024`, but that feature is not stabilized in this version of Cargo (1.75.0).
```

También múltiples:

```
warning: spurious network error (3 tries remaining): failed to get successful HTTP response from `http://35.245.43.102/cargo/crates/.../download` (35.245.43.102), got 502
body:
{"error":"failed to fetch crate"}
```

### 2.2 Offline
- Código de salida: **101**
- Error literal:

```
error: failed to download `adler2 v2.0.1`

Caused by:
  attempting to make an HTTP request, but --offline was specified
```

### 2.3 Sparse
- Código de salida: **101**
- Mismo fallo `digest v0.11.3` / `edition2024` / Cargo 1.75.0

### Veredicto Rust
**FALLÓ POR RED + TOOLCHAIN INCOMPATIBLE** — no se obtuvo `Finished` ni errores `error[E0xxx]` del código fuente de Neox AI. El compilador no llegó a type-checkear `mcp/mod.rs`, `db/mod.rs`, etc.

## 3. Compilación frontend

- `node_modules/.bin/tsc`: ausente (exit 2)
- `npx --no-install tsc --version`: exit 1 — `npm error npx canceled due to missing packages and no YES option: ["tsc@2.0.4"]`
- `npm install --prefer-offline`: **timeout a los 90s**; `node_modules` incompleto (sin `.bin`)
- `npm run build`: **NO VERIFICADO** — razón: TypeScript no instalado localmente; npm install no completó en el tiempo límite

### Veredicto frontend
**NO DISPONIBLE / FALLÓ POR ENTORNO** — sin evidencia de `tsc --noEmit` exit 0.

## 4. Análisis estático Rust (no confirmado por compilador)

Documentos:
- `docs/AUDIT_RUST_mcp.md`
- `docs/AUDIT_RUST_db.md`
- `docs/AUDIT_RUST_commands.md`
- `docs/AUDIT_RUST_lib.md`

Resumen de severidades (riesgos estáticos):
- Críticos: 0 confirmados por compilador
- Altos (potenciales): framing MCP, toolchain 1.75 vs rust-version 1.77, proxy registry 502
- Medios: unwrap_or en paths no críticos; expect en `lib.rs` run
- Bajos/info: comandos huérfanos, línea-delimited JSON vs Content-Length MCP

## 5. Alineación IPC

Ver sección del informe principal y tablas en este archivo bajo § IPC.

Comandos registrados en `lib.rs` invoke_handler: 42 entradas (greet … save_agent_execution).

Invocaciones TS observadas vía `invoke("...")` en `src/`.

## 6. Mock MCP

- Existe: sí (`scripts/mock-mcp-server.mjs`, 1931 bytes)
- Sesión única (mismo proceso): initialize + notification + tools/list + tools/call echo → `neox-ok`
- Códigos de salida de pruebas de sesión e individuales: **0**
- Evidencia literal en informe final de la sesión de auditoría

## 7. Riesgos priorizados

1. **Toolchain Cargo 1.75.0** no puede resolver dependencias que requieren `edition2024` (bloqueo total de `cargo check` aquí).
2. **Registry proxy** `http://35.245.43.102` responde **502** intermitente al descargar crates.
3. **MCP Rust usa JSON por líneas**, no framing `Content-Length` del MCP estándar — riesgo de incompatibilidad con servidores MCP reales.

## 8. Verificable aquí vs otro entorno

| Verificable aquí | Requiere otro entorno |
|------------------|----------------------|
| Git status/log | cargo check completo (Rust ≥1.77+, crates.io estable) |
| curl a registries | webkit2gtk / gtk para Tauri Linux |
| Mock MCP JSON-RPC sesión | `tauri dev` + spawn MCP in-app |
| Grep IPC alineación nominal | `tsc --noEmit` / `vite build` con node_modules completo |
| Análisis estático de fuentes | API keys / modelos reales |

## 9. Conclusión honesta

La evidencia demuestra que **este entorno no pudo compilar el backend Rust ni type-checkear el frontend**. El mock MCP **sí** completa una sesión JSON-RPC por stdio con la herramienta `echo`. La alineación de **nombres** de comandos IPC entre TS y Rust es en gran parte consistente, con matices de camelCase/`serverId` vs `server_id` que Tauri suele normalizar (no verificado en runtime). **No se declara el proyecto compilable ni terminado.**
