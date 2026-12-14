# Mind Light Sovereign AWS Edition (BYO-AWS & BYO-Database)

Deploy Mind Light Open Core directly inside a 501(c)(3) nonprofit's own AWS account using **AWS Nonprofit Credits** (typically \$1,000 to \$5,000/year via TechSoup).

## Modes

1. **Plain Mode (`philMode: 'off'`, default):** Zero AI resources provisioned. Full governed workspace for grants, restricted funds, multi-source CSV reconciliation, SQL-enforced `people.restricted` confidentiality, approvals, and `.docx`/`.pdf` exports.
2. **Private VPC AI (`philMode: 'bedrock'`):** Adds an invoke-only Amazon Bedrock role and automatically disables Bedrock model invocation logging so zero prompts or completions are retained.
3. **Fresh Sovereign Database (`databaseMode: 'provision-aurora'`, default):** Provisions a private VPC (zero public DB exposure) + Aurora Serverless v2 Postgres (0.5 to 2 ACU) + customer-managed KMS key + encrypted S3 document vault.
4. **Existing AWS Database Bolt-On (`databaseMode: 'existing-rds'`):** Skips creating a duplicate database cluster and installs Mind Light into a dedicated schema (`dbSchema: 'mindlight'`) inside your existing RDS/Aurora Postgres cluster.

## Read-Only Warehouse / Ledger Bolt-On (`postgres_fdw`)

Organizations with an existing donor, inventory, or accounting database can keep that database untouched and read-only:

```sql
CREATE SCHEMA IF NOT EXISTS mindlight;
CREATE EXTENSION IF NOT EXISTS postgres_fdw;

-- Mount existing read-only source tables into a staging schema without mutating legacy systems.
-- Mind Light stores only human coding overlays (_mindlight_overlays), grant allocations,
-- staged approvals (governed_actions), and receipts in the mindlight schema.
```

## Stack Source

- CDK construct: [nonprofitSovereignStack.mjs](nonprofitSovereignStack.mjs)
- Unit tests: [nonprofitSovereignStack.test.mjs](nonprofitSovereignStack.test.mjs)
