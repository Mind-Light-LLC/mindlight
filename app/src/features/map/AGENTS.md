<!-- GENERATED from config/repo-contract.yaml. Do not hand-edit. -->

# Discovery Map

These instructions apply only below this directory. Root authority: [`AGENTS.md`](../../../AGENTS.md).

## Local boundaries

- Owner: `discovery`. Escalation: `public_truth`. Risk: `yellow`.
- Allowed: `src/features/map/**`
- Public entrypoints: `src/features/map/index.ts`.
- Governing rules: `.claude/rules/multi-agent-factory.md`, `.claude/rules/public-site.md`.

## Commands

- `npm run lint`
- `npx vitest run`
- `npm run verify:quick`

## Proof obligations

- Rendered map state with availability claims checked against returned data
