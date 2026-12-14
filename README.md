![Mind Light: Open-Source Operating Record for Public Benefit](docs/assets/mindlight-cover.jpg)

<br />

<div align="center">
  <a href="https://mindlight.studio">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/assets/mindlight-logo-dark.png" />
      <source media="(prefers-color-scheme: light)" srcset="docs/assets/mindlight-logo-light.png" />
      <img alt="Mind Light" src="docs/assets/mindlight-logo-light.png" height="72" />
    </picture>
  </a>

  <p>
    <strong>Open-source operating record for nonprofits, foundations, corporate giving teams, and community aid programs.</strong>
  </p>

  <p>
    <a href="https://mindlight.studio">Website</a> ·
    <a href="https://mindlight.studio/docs">Docs</a> ·
    <a href="docs/quickstart.md">Quickstart</a> ·
    <a href="docs/use-your-own-ai.md">Use Your Own AI</a> ·
    <a href="docs/api.md">API Reference</a> ·
    <a href="python/README.md">Python Grant Ingestor</a> ·
    <a href="LICENSE">License (AGPLv3)</a>
  </p>
</div>

---

## What Teams Use Mind Light For Internally

Most community organizations stitch together spreadsheets, QuickBooks exports, grant portals, and shared folders by hand. Mind Light gives your team one governed Postgres record that sits cleanly alongside the accounting and payment tools you already use.

- **Track restricted grants and fund balances above QuickBooks:** Keep QuickBooks, Xero, or your accountant's ledger untouched. Tag expenses to specific grant awards, programs, and restricted funds, and pull a clean 90-day board financial packet whenever your treasurer or finance committee asks.
- **Clean up messy CSVs without silent overwrites:** Combine exports from PayPal, Stripe, Benevity, Keela, or old Excel trackers using saved column mappings and deterministic duplicate checks.
- **Index federal, state, and local grant portals in Python:** Run or extend our open-source Python [`grant_ingestor`](python/README.md) adapters to crawl public NOFOs, state portals, and grant solicitations.
- **Stay ahead of grant deadlines and state filings:** Track active grant applications, award deliverables, and federal or state compliance obligations (`Form 990`, `CA RRF-1`, charitable registration renewals) in one place.
- **Protect confidential client and survivor records in SQL:** Domestic violence shelters, legal aid clinics, housing programs, and youth organizations can run program reporting for the board while `people.restricted` rows remain locked down inside Postgres Row-Level Security (`supabase/migrations/`).
- **Require human sign-off before anything changes (`Waiting on you`):** Whether a teammate uploads a spreadsheet, a script hits the REST API, or an AI agent drafts an update, consequential writes stage for a named human approver before changing your records.
- **Build internal tools on your own data:** Query live fund balances, grant allocations, programs, and compliance posture from Google Sheets, Power BI, Python scripts, Claude Code, or Cursor via `/api/v1` and `/mcp`.

---

## How to Use Mind Light

### 1. Run Locally on Your Computer (1 Command, No AI Keys)

```bash
git clone https://github.com/Mind-Light-LLC/mindlight.git
cd mindlight
./start.sh
```

Starts Postgres 17 and the Mind Light web app at `http://localhost:5173` in **Plain Mode** (`VITE_PHIL_MODE=off`). You don't need an OpenAI or Anthropic key to run or audit the platform.

### 2. Use Free in Your Browser

Prefer not to manage servers? Create a free workspace in 60 seconds at **[https://mindlight.studio/login](https://mindlight.studio/login)** (unlimited seats on the free Standard tier).

### 3. Bring Your Own AI (or Turn AI Off)

Open **`Settings > Phil`** inside any workspace to pick how AI works for your organization:

1. **Managed Phil:** Works out of the box on Mind Light Cloud with citations back to your records.
2. **Paste your own Claude or OpenAI key:** Use your own Anthropic, OpenAI, or OpenRouter account right inside Mind Light chat. Your key stays in your browser (`localStorage`) and is never written to our database.
3. **Connect Claude Code, Cursor, or Codex over MCP:** Hide Mind Light's built-in chat and connect your coding agent directly to your governed record:
   ```bash
   claude mcp add --transport http mindlight https://mindlight.studio/mcp \
     --header "Authorization: Bearer mlk_phil_YOUR_KEY"
   ```
4. **Plain Mode (`PHIL_MODE=off`):** Turn AI completely off while keeping grants, funds, CSV cleanup, compliance calendars, approvals, and PDF/`.docx` exports active.

See [docs/use-your-own-ai.md](docs/use-your-own-ai.md) and [SKILL.md](SKILL.md) for details.

### 4. Deploy on Your Nonprofit's AWS Credits

501(c)(3) nonprofits typically qualify for $1,000 to $5,000/year in AWS Nonprofit Credits via TechSoup. Deploy [`deploy/aws-nonprofit-stack.mjs`](deploy/aws-nonprofit-stack.mjs) inside your own AWS account to run on a private Aurora Serverless v2 database (or attach a `mindlight` schema to your existing AWS RDS Postgres database) with your own KMS encryption key.

---

## Repository Layout

```text
mindlight/
├── app/          React 18 + TypeScript + Vite web workspace
├── python/       Python grant portal ingestor (federal & state adapters, NOFO crawler)
├── supabase/     Postgres 17 RLS migrations, REST API (/api/v1), and MCP server (/mcp)
├── deploy/       Docker Compose and Sovereign AWS Nonprofit CDK stack
├── docs/         Quickstart, AI/MCP setup, API reference, and commercial terms
├── SKILL.md      Agent skill for Claude Code, Cursor, and Codex
├── SECURITY.md   Vulnerability reporting and security guarantees
└── start.sh      One-command local launcher
```

---

## License

- **Open Core:** [GNU AGPLv3](LICENSE)
- **Enterprise, Managed BYO-AWS & Clearinghouse Network:** [Commercial License](docs/commercial-license.md) · [Trademarks](docs/trademarks.md)
