# Lab MCP connectors (authorized use)

Optional stdio MCP servers for **authorized** reverse-engineering and capture review. They do not bundle Ghidra or Wireshark; they call tools if installed.

| Server | Path | Tools |
|--------|------|--------|
| Binary triage | `scripts/mcp/neox-binary-triage.mjs` | `file_info`, `strings_sample`, `entropy_estimate` |
| Ghidra bridge | `scripts/mcp/neox-ghidra.mjs` | `ghidra_status`, `ghidra_analyze_file` (needs `GHIDRA_HOME` / `analyzeHeadless`) |
| PCAP triage | `scripts/mcp/neox-pcap-triage.mjs` | `tshark_status`, `pcap_summary`, `pcap_endpoints` (needs `tshark`) |

## Register in Neox

1. Settings → MCP Servers → Add  
2. Command example: `node /absolute/path/to/neox-ai/scripts/mcp/neox-binary-triage.mjs`  
3. Trust → Enable → Connect  

## Agents

- **Reverse Engineering Agent** — static triage on authorized binaries  
- **Security Lab Agent (Authorized)** — scoped lab / defensive analysis  

Always stay within systems and data you are permitted to analyze.
