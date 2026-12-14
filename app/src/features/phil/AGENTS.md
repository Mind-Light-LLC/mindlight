<!-- GENERATED from config/repo-contract.yaml. Do not hand-edit. -->

# Phil

These instructions apply only below this directory. Root authority: [`AGENTS.md`](../../../AGENTS.md).

## Local boundaries

- Owner: `phil-platform`. Escalation: `ai_safety_or_tenant_write`. Risk: `yellow`.
- Allowed: `src/features/phil/**`
- Public entrypoints: `src/features/phil/index.ts`.
- Governing rules: `.claude/rules/multi-agent-factory.md`, `.claude/rules/phil.md`, `.claude/rules/model-dependence.md`, `.claude/rules/edge-functions.md`, `.claude/rules/schema-truth.md`.

## Commands

- `npm run phil:eval:honest`
- `npm run typecheck:edge`
- `npm run verify:quick`

## Proof obligations

- Real Phil turn with citations and durable receipt when a write is involved
