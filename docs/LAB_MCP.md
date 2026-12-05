# Lab MCP connectors (authorized use)

Optional stdio MCP servers. Neox is **trust-first**: new servers stay **untrusted and disabled** until you **Trust → Enable → Connect** in Settings. Nothing runs until that authorization.

| Server | Path | Tools |
|--------|------|--------|
| Binary triage | `scripts/mcp/neox-binary-triage.mjs` | `file_info`, `strings_sample`, `entropy_estimate` |
| Ghidra bridge | `scripts/mcp/neox-ghidra.mjs` | `ghidra_status`, `ghidra_analyze_file` (needs `GHIDRA_HOME` / `analyzeHeadless`) |
| PCAP triage | `scripts/mcp/neox-pcap-triage.mjs` | `tshark_status`, `pcap_summary`, `pcap_endpoints` (needs `tshark`) |
| **Windows tools** | `scripts/mcp/neox-windows-tools.mjs` | `get_system_info`, `list_drivers`, `run_command` (**Windows host only**) |

## Register in Neox (all MCP servers)

1. **Settings → MCP Servers → Add**
2. Command (example, adjust to your install path):

```text
node C:\path\to\neox-ai\scripts\mcp\neox-windows-tools.mjs
```

On Linux/macOS lab machines (binary/pcap/ghidra):

```text
node /absolute/path/to/neox-ai/scripts/mcp/neox-binary-triage.mjs
```

3. **Trust** the server  
4. **Enable**  
5. **Connect**  

Until step 3–5, Neox will not spawn the process or expose tools to agents.

## Windows tools (`neox-windows-tools`)

Use only on **machines you own or administer**.

| Tool | Purpose |
|------|---------|
| `get_system_info` | OS caption, build, arch, hostname, uptime (PowerShell / CIM) |
| `list_drivers` | Sample of drivers via `pnputil /enum-drivers` or `Win32_PnPSignedDriver` |
| `run_command` | Local `powershell` (default) or `cmd` with timeout (≤60s) and truncated stdout/stderr |

Soft filters block a few clearly destructive patterns (`format`, `diskpart`, etc.); they are **not** a full sandbox. Prefer the OS permission profile in Neox and least privilege on the Windows account.

### Example registration (Windows)

1. Install Node.js 20+ on the PC  
2. Clone or copy the `neox-ai` tree so `scripts/mcp/neox-windows-tools.mjs` exists  
3. In Neox: Settings → MCP Servers → Add  
4. Command:

```text
node C:\Users\YOU\neox-ai\scripts\mcp\neox-windows-tools.mjs
```

5. Trust → Enable → Connect  
6. Confirm tools appear: `get_system_info`, `list_drivers`, `run_command`

## Agents

- **Reverse Engineering Agent** — static triage on authorized binaries  
- **Security Lab Agent (Authorized)** — scoped lab / defensive analysis  

Always stay within systems and data you are permitted to analyze.
