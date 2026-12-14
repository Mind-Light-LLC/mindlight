---
name: mindlight-governed-record
description: Connect Claude Code, Cursor, Codex, or custom MCP agents to a Mind Light nonprofit workspace to inspect grants, restricted funds, programs, and compliance and stage proposals for human approval.
---

# Mind Light Governed Record Skill

Use this skill whenever an operator asks you to read or propose changes against their Mind Light organization record over MCP (`https://mindlight.studio/mcp`) or REST (`https://api.mindlight.studio/v1`).

## Quick Connect

1. In Mind Light, open `Settings > Phil > Outside agents (MCP)`.
2. Enable `Allow outside agents` and mint a `Read and stage` key (`mlk_phil_...`).
3. Register the MCP server in your coding platform:
   ```bash
   claude mcp add --transport http mindlight https://mindlight.studio/mcp --header "Authorization: Bearer mlk_phil_..."
   ```

## Operating Rules

1. **Orient first:** Call `GET /api/v1/me` (or `tools/list` over MCP) to verify active scopes (`mcp:read`, `mcp:stage`) and rate budget (`120` req/min).
2. **Cite source records:** Every financial or grant answer must cite the returned award ID, fund ID, or budget row, never public Form 990 estimates.
3. **Confidentiality boundary:** Never attempt to read or reconstruct survivor, case (`people.restricted`), or raw donor PII. Mind Light's read guard blocks restricted capabilities by design.
4. **Stage, never bypass:** External agents cannot mutate canonical tables directly. Stage every proposed change (`POST /api/v1/proposals` or the matching MCP stage tool) with a clear `reason_for_approver` so a named human administrator can review and approve it in Mind Light's `Waiting on you` queue.
