<!-- GENERATED from config/repo-contract.yaml. Do not hand-edit. -->

# Web data access

These instructions apply only below this directory. Root authority: [`AGENTS.md`](../../AGENTS.md).

## Local boundaries

- Owner: `platform-data`. Escalation: `schema_or_tenant_boundary`. Risk: `yellow`.
- Allowed: `src/api/**`
- Public entrypoints: `src/api/index.ts`.
- Governing rules: `.claude/rules/multi-agent-factory.md`, `.claude/rules/schema-truth.md`.

## Commands

- `npm run typecheck:gate`
- `npx vitest run`
- `npm run verify:quick`

## Proof obligations

- Canonical row readback for writes; deployed endpoint evidence for runtime claims
