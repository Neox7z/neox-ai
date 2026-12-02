# Skill: Network capture review (authorized lab)

Use only on PCAPs and environments covered by explicit authorization / rules of engagement.

## Typical workflow
1. Confirm capture source and scope.
2. High-level protocol mix and conversation endpoints (`tshark` summaries).
3. Note anomalies for defensive follow-up; avoid payload weaponization advice.

## Tools in Neox
- MCP `neox-pcap-triage` when `tshark` is installed
- Read-only analysis mindset

## Boundaries
- Do not scan or attack networks outside the approved scope.
- Do not provide offensive intrusion playbooks for production systems.
