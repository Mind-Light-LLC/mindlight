<!-- GENERATED from config/repo-contract.yaml. Do not hand-edit. -->

# Public marketing routes

These instructions apply only below this directory. Root authority: [`AGENTS.md`](../../../AGENTS.md).

## Local boundaries

- Owner: `product-web`. Escalation: `public_truth`. Risk: `yellow`.
- Allowed: `src/features/simple-landing/**`
- Public entrypoints: `src/features/simple-landing/index.ts`.
- Governing rules: `.claude/rules/multi-agent-factory.md`, `.claude/rules/public-site.md`.

## Commands

- `npm run lint`
- `npx vitest run`
- `npm run verify:quick`

## Proof obligations

- Rendered public route at desktop and mobile widths; live URL readback after deployment
