# Phil LAM (Large Action Model) layout — **repository standard**

All **TaskAction** intermediate representation (IR), **closed catalogs**, and **validators** for Phil-driven product actions live here. Do not scatter ad-hoc action JSON types under `hooks/` or `runtime/`.

## Folders

| Path               | Role                                                                                                                                                                        |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `schema/`          | `TaskActionV1` types, version constant, **`validateTaskAction`** (pure).                                                                                                    |
| `catalog/`         | Allowlists: action kinds, risk policy, navigate/modal targets.                                                                                                              |
| `catalog/targets/` | Per-target families: `navigation.ts`, `modals.ts`, **`formPatch.ts`**, **`fetchContext.ts`**. Add `assistantActions.ts` when enriching beyond `assistantActions.hasAction`. |
| `runtime/`         | **Client:** `mergeLamClientValidation` (feature-flagged telemetry + optional strict strip).                                                                                 |
| `executor/`        | **Client:** `executeTaskActions` — **dry-run receipts only** until live mapping lands.                                                                                      |
| `mapping/`         | (Next) Map validated `TaskAction` → `assistantActions.execute` / tab bus / modals — **no** duplicate business rules.                                                        |

## Rules

1. **Imports:** Consumers use `@/features/phil` barrel only (see `index.ts` in this feature).
2. **Writes:** LAM never bypasses `assistantActions` or RLS; **`risk`** must match `catalog/riskPolicy.ts` expectations.
3. **Edge parity:** `supabase/functions/_shared/lam/README.md` — server validates before returning executable steps to clients.
4. **Client gate (optional):** Set `VITE_PHIL_LAM_VALIDATE=1` to validate `envelope.artifacts.taskActions` after tactical / v2 responses; see `mergeLamClientValidation` in `lam/runtime/`.

## Docs

- **North star + phased roadmap (ship against this):** `docs/engineering/PHIL_LAM_CONTRACT.md`
- Harness / eval contract: `docs/engineering/PHIL_HARNESS.md` (LAM section).
- Agent map: `AGENTS.md` → Layout table.
