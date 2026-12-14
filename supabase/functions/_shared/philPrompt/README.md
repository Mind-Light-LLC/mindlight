# philPrompt — canonical model-prompt assembly

One typed context pack, one token budget, one deterministic render. This subsystem
is the replacement for the hand-assembled, char-sliced prompt template in
[`philWorkflowPrompt.ts`](../philWorkflowPrompt.ts).

## Why this exists

The live prompt was a single 146-line template that concatenated ~17 loose inputs
with hardcoded `.slice(0, N)` char budgets, and it drifted from the versioned
provenance bundle ([`philContextBundle.ts`](../philContextBundle.ts)). That is the
"mess" this untangles: the model now receives one structured, budgeted, inspectable
object, and the same object can be exported for provenance with no drift.

## Layout

| File                    | Role                                                                                   |
| ----------------------- | -------------------------------------------------------------------------------------- |
| `types.ts`              | `PhilPromptContext`, `PhilContextSection`, version constant, result types.             |
| `tokenEstimate.ts`      | Dependency-free token estimate. Swappable for a real tokenizer behind one signature.   |
| `budgetAllocator.ts`    | Priority-based fit: required sections kept, optional overflow compressed then dropped. |
| `renderPrompt.ts`       | Pure, deterministic render. Stable section order.                                      |
| `buildModelPrompt.ts`   | The one call: estimate, allocate, render, report included/dropped + token estimate.    |
| `fromWorkflowInputs.ts` | Phil use-case map (section priorities + legacy char caps as `maxTokens`).              |

The engine (`types` / `tokenEstimate` / `budgetAllocator` / `renderPrompt` /
`buildModelPrompt`) is generic. Only `fromWorkflowInputs.ts` encodes Phil's domain
judgment, so any other AI feature can reuse the engine with its own thin map.

## Design principles (frontier-aligned, our use case)

1. **Token budget, not char slices.** One budget plus a priority order, not 13 magic numbers.
2. **Priority and required.** Verified calculations, missing inputs, governance, and the
   user's request never drop; research, generic context, and traces degrade first.
3. **Deterministic and inspectable.** Pure functions; the result reports exactly what was
   included and dropped plus the token estimate, ready for telemetry and provenance.
4. **Model-agnostic.** Budget is a parameter, so it works across providers.
5. **Economy mode.** A single budget multiplier, a real cost lever.
6. **Single source of truth.** One pack feeds both the model and the provenance export.

## Migration

`buildModelPrompt(philPromptContextFromWorkflow(sameInputs), { totalBudget })` is a
drop-in for the current `buildWorkflowPrompt(...)` call at
[`philWorkflow.ts`](../philWorkflow.ts) (single call site). The `maxTokens` values in
`fromWorkflowInputs.ts` mirror the legacy char caps, so the swap is parity by default;
the global budget and priority dropping are the new behaviour. Wiring it in is a
reviewed step (touches the Phil runtime), so it ships behind that review, not silently.

## Tests

`supabase/functions/tests/phil-context-*.test.ts`. Run from `supabase/functions`:

```bash
deno test --allow-read tests/phil-context-budget.test.ts \
  tests/phil-context-render.test.ts \
  tests/phil-context-build-model-prompt.test.ts
```
