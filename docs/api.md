# REST API & MCP Reference

Mind Light's REST API and MCP server run on one shared permission, rate-limit, and audit pipeline.

- **REST Base URL:** `https://api.mindlight.studio/v1` (also available at `https://mindlight.studio/api/v1`)
- **MCP Server URL:** `https://mindlight.studio/mcp`
- **Authentication:** `Authorization: Bearer <YOUR_WORKSPACE_KEY>`

## Quick Example

```bash
# 1. Check your key and active permissions
curl https://api.mindlight.studio/v1/me \
  -H "Authorization: Bearer $MINDLIGHT_API_KEY"

# 2. Read restricted and unrestricted fund balances
curl "https://api.mindlight.studio/v1/finance/funds?limit=25" \
  -H "Authorization: Bearer $MINDLIGHT_API_KEY"

# 3. Propose a change (stages for human approval, never overwrites silently)
curl -X POST https://api.mindlight.studio/v1/proposals \
  -H "Authorization: Bearer $MINDLIGHT_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "action": "grant_allocation_upsert",
    "summary": "Allocate $25,000 Youth Grant to After-School Tutoring",
    "payload": {
      "grant_id": "grt_01J9EXAMPLE",
      "program_id": "prg_01J9EXAMPLE",
      "amount_cents": 2500000
    }
  }'
```

## Core Endpoints

| Method | Path                         | What It Does                                                         |
| :----- | :--------------------------- | :------------------------------------------------------------------- |
| `GET`  | `/api/v1/me`                 | Check workspace identity, active scopes, and rate-limit budget.      |
| `POST` | `/api/v1/proposals`          | Stage a change into `Waiting on you` for a named human approver.     |
| `GET`  | `/api/v1/finance/funds`      | List restricted and unrestricted fund balances above your ledger.    |
| `GET`  | `/api/v1/finance/board-pack` | Pull a board-ready financial summary (for example `?windowDays=90`). |
| `GET`  | `/api/v1/grant-applications` | List active, submitted, or awarded grant applications.               |
| `GET`  | `/api/v1/grant-allocations`  | Read restricted grant allocations across programs.                   |
| `GET`  | `/api/v1/programs`           | List active programs and aggregate metrics (never exposes PII).      |
| `GET`  | `/api/v1/compliance/posture` | Check federal and state filing posture (`US-FED`, `US-CA`).          |
| `GET`  | `/api/v1/work-items`         | List open staged items waiting for human approval.                   |
| `POST` | `/mcp`                       | Connect Claude Code, Cursor, ChatGPT, or Codex via Streamable HTTP.  |
