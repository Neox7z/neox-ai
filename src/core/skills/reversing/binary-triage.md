# Skill: Binary triage (authorized lab)

Use only on binaries and firmware images you are authorized to analyze.

## Typical workflow
1. Identify file type (`file`, magic bytes).
2. Extract printable strings and interesting paths/URLs (noise-filter long runs).
3. Estimate section entropy to spot compression/packing *candidates* (not proof).
4. Document findings; prefer evidence over speculation.

## Tools in Neox
- MCP `neox-binary-triage` (strings / entropy helpers)
- Terminal (permission profile permitting it)
- Ghidra headless bridge when installed (`neox-ghidra`)

## Boundaries
- No exploitation steps for live third-party systems.
- No credential harvesting or malware distribution guidance.
