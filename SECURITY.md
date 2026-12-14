# Security Policy

Mind Light handles financial, grant, donor, and constituent records for public-benefit organizations. We take security issues seriously.

## Reporting a Vulnerability

Please do **not** open a public GitHub issue for security vulnerabilities.

Email **[security@mindlight.studio](mailto:security@mindlight.studio)** with:

1. A short description of the issue and the affected file or endpoint.
2. Steps to reproduce.
3. What data or permission boundary could be affected.

We reply within 48 hours and coordinate a fix before public disclosure.

## Built-In Security Guarantees

- **Row-Level Security in Postgres:** Tenant isolation and `people.restricted` confidentiality rules live directly in [`supabase/migrations/`](supabase/migrations/), where anyone can audit them.
- **Human Sign-Off on Writes:** API and MCP proposals (`POST /api/v1/proposals`) stage into `Waiting on you` and require a named human approver before changing records.
- **Plain Mode (`PHIL_MODE=off`):** Organizations can disable AI across their workspace or self-hosted server so zero data is ever sent to any model.
- **Local-Only BYOK Keys:** When a user pastes their own Claude or OpenAI key in `Settings > Phil`, the key stays in their browser (`localStorage`) and is never written to Mind Light database tables. Workspaces in HIPAA or confidential mode block direct third-party consumer API keys automatically.
