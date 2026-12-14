# Mind Light Open Source & Sovereign Deployment Guide

Mind Light is dual-licensed under **GNU AGPLv3** ([LICENSE](LICENSE)) and a **Commercial License** ([COMMERCIAL-LICENSE.md](COMMERCIAL-LICENSE.md)).

Every nonprofit should be able to inspect its database security policies, operate completely without AI when required by board or survivor-confidentiality rules, run inside its own AWS account using AWS Nonprofit Credits, or bolt Mind Light onto an existing Postgres database without lock-in.

## 1. Open-Core vs. Commercial Boundary

| Layer                                    | License                | What It Includes                                                                                                                                                                                                                                                                                                |
| :--------------------------------------- | :--------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Single-Org Governed Workspace**        | **AGPLv3 (Open Core)** | The 9 core objects (Org Record, Programs, Donors/Gifts, Grants, Basic Finance overlays, Team/Roles, Approvals/Audit, Jurisdiction Obligations, and Phil workspace), Postgres RLS policies, `Needs you` approval gates, card-grid widgets/kits, MCP server, CSV/connector adapters, and portable SHA-256 export. |
| **Plain Mode & Private AI**              | **AGPLv3 (Open Core)** | Full zero-AI operation (`PHIL_MODE=off`), Bring-Your-Own-Key (`PHIL_MODE=byok`), and private VPC **Amazon Bedrock** (`PHIL_MODE=bedrock`) with invocation logging disabled.                                                                                                                                     |
| **BYO-AWS & BYO-Database**               | **AGPLv3 (Open Core)** | 1-click Nonprofit Sovereign AWS CDK stack (`packages/open-source/`), existing RDS/Postgres schema install (`DB_SCHEMA`), read-only `postgres_fdw` bolt-on templates, and `packages/open-source/docker-compose.yml`.                                                                                             |
| **Six-Sided Clearinghouse & Enterprise** | **Commercial / Cloud** | Hosted multi-tenant Clearinghouse network (3-Tier Org Search, Shared Funder Data Rooms, Warm Intros, bilateral settlement), enterprise KMS multi-hat enclaves, SSO/SAML, multi-chapter consolidation, managed OAuth apps, and hosted voice/alignment training pipelines (`projects/`).                          |

## 2. Plain Mode (`PHIL_MODE=off`)

Organizations with strict survivor confidentiality (VAWA, DV shelters, legal aid) or board AI moratoriums can run Mind Light **100% plain**:

- **Environment switch:** Set `PHIL_MODE=off` (backend) and `VITE_PHIL_MODE=off` (web build).
- **Per-organization toggle:** Administrators can toggle **Plain Mode (Disable Phil AI)** inside `Settings > Phil > Data and privacy`.
- **What still works in Plain Mode:** Multi-source CSV reconciliation and deterministic deduplication, restricted-fund `_mindlight_overlays`, program intake and SQL-enforced `people.restricted` confidentiality, `US-FED` / `US-CA` obligation calendars, named `Needs you` approvals, `.docx`/`.pdf` exports, and portable org export.

## 3. Three Deployment Modes for Nonprofits

### Mode 1: Mind Light Cloud (`mindlight.studio`)

Zero-IT hosted SaaS with a free Standard workspace (unlimited seats, plain tools, CSV import, approvals, and portable export) and flat-rate Plus/Pro tiers for managed Phil capacity and connectors.

### Mode 2: 1-Click Bring Your Own AWS (`packages/open-source/`)

Designed for 501(c)(3) organizations using **AWS Nonprofit Credits** (typically \$1,000 to \$5,000/year via TechSoup):

- Deploys an isolated VPC, customer-managed AWS KMS key, encrypted S3 document vault, Aurora Serverless v2 Postgres (or connects to an existing RDS endpoint), and optional **Amazon Bedrock** invoke-only IAM policy with invocation logging disabled.
- Estimated steady-state AWS spend: ~\$30 to \$60/month, covered by standard AWS Nonprofit Credit grants.

### Mode 3: Bring Your Own Database (Bolt-On Without Migration)

For mid-to-large nonprofits that already manage an AWS RDS/Aurora Postgres database or data warehouse:

1. **Dedicated Schema:** Pass `EXISTING_DATABASE_URL` and `DB_SCHEMA=mindlight` to install Mind Light's governed tables inside your existing Postgres cluster.
2. **Read-Only Foreign Data Bolt-On:** Mount your existing donor, warehouse, or accounting tables read-only via `postgres_fdw` and keep Mind Light limited to `_mindlight_overlays`, grant budgets, and `governed_actions`.

## 4. Quick Local Plain-Mode Start

```bash
docker compose -f packages/open-source/docker-compose.yml up
```

This boots Postgres 17 + the Mind Light web workspace in Plain Mode (`VITE_PHIL_MODE=off`) with zero external AI keys required.
