# Nonprofit World Model

**Status:** Phases 1-6 shipped (domain, registry, adapters, state, dynamics, planning)
**Location:** `supabase/functions/_shared/world-model/`

## What this is

A canonical representation of the nonprofit domain, a transport-agnostic
capability registry, and forkable state primitives for what-if planning.
Together they form the substrate every later phase depends on.

### Domain model (`domain/`)

Typed entity definitions for the nonprofit state space. Every snapshot builder
in the codebase (phil-v2/snapshot, buildOrgContextPack, crossPillarSnapshot,
public-org-context, src/api/domains/nonprofits) becomes a **projection** of this
single canonical model.

Entities: `Organization`, `Program`, `Grant`, `Campaign`, `Event`, `Donation`,
`TeamMember`, `Funder`.

The top-level `WorldModelSnapshot` composes them into a single coherent state.

### Capability registry (`registry/`)

Transport-agnostic capability declarations with real handlers. Each capability:

- Reads or writes canonical nonprofit domain data
- Declares its scope (`public | workspace | staff`)
- Has an input schema (JSON-Schema-compatible) validated on invoke
- Executes via `invoke(name, args, ctx)` with scope re-check

Phil v2's domain tools now delegate to this registry via the bridge (Phase 2).

### Forkable state (`state/`)

Phase 3 primitives for hypothetical branching of nonprofit state:

- **`forkSnapshot()`** — deep-copy a snapshot into an independent mutable value
- **`diffSnapshots(before, after)`** — compute added/removed/modified entities
- **`createWorkspace()` / `forkInWorkspace()`** — manage multiple scenarios with lineage
- **`serializeSnapshot()` / `deserializeSnapshot()`** — JSON-safe transport

This enables Phil to answer "what if" questions by forking the current state,
simulating changes, and computing the diff — without touching the live database.

## Ground rule (provenance)

Anything Phil presents as a fact about a specific nonprofit must trace to a row
that org owns, never to model invention. When workspace tables are empty, Phil
asks through bounded intake instead of inventing program outcomes, grant
amounts, or results. Two consequences are enforced in the Phil tools:

- **Predictions** (`dynamics/`) are presented as nonprofit-sector benchmarks,
  labeled `basis: 'sector_benchmark'`, until the org has real history.
- **Planning** (`planning/`) output is qualitative suggestion (action ideas and
  rationale), never costed plans or invented dollar or effort figures.

This rule previously lived in a standalone `NONPROFIT_WORLD_MODEL.md` doc; it
now lives with the code it governs.

## Phase map

| Phase | Delivers                                    | Status      |
| ----- | ------------------------------------------- | ----------- |
| 1     | Domain model (S) + Capability registry (A)  | **Shipped** |
| 2     | Gemini adapter + Phil v2 registry migration | **Shipped** |
| 3     | Forkable state (snapshot branching)         | **Shipped** |
| 4     | Deterministic transition function           | **Shipped** |
| 5     | Bayesian dynamics (sector-prior estimates)  | **Shipped** |
| 6     | Planning (goal-directed suggestions)        | **Shipped** |

Phil reaches these through tools in `phil-v2/tools/`: `what_if` (Phase 4
transition), `get_predictions` (Phase 5), and `suggest_next_steps` (Phase 6).
Phase 5 figures are gated as sector benchmarks until an org has real history,
and Phase 6 output is qualitative suggestion only. See the ground rule above.

## Usage

```ts
import { type WorldModelSnapshot, createEmptySnapshot } from '../_shared/world-model/mod.ts';
import { CAPABILITY_CATALOG, invoke } from '../_shared/world-model/mod.ts';
import {
  forkSnapshot,
  diffSnapshots,
  summarizeDiff,
  createWorkspace,
  forkInWorkspace,
} from '../_shared/world-model/mod.ts';

// Fork current state and simulate a change
const workspace = createWorkspace(currentSnapshot);
const scenario = forkInWorkspace(workspace, workspace.rootId, 'If Ford grant fails');
scenario.snapshot.grants = scenario.snapshot.grants.filter(
  (g) => g.funderName !== 'Ford Foundation',
);

// See what changed
const diff = diffSnapshots(workspace.branches.get(workspace.rootId)!.snapshot, scenario.snapshot);
console.log(summarizeDiff(diff)); // "grants: -1"
```

## Design principles

1. **Zero runtime cost** — Deno tree-shakes; nothing imports this yet.
2. **One canonical truth** — Every consumer projects from here; no new
   bespoke snapshots without updating the domain model first.
3. **Clean seams** — Each phase adds a layer; no phase rewrites a prior one.
4. **Immutable-by-convention** — Snapshots are values; fork before mutating.
5. **Serializable** — Every snapshot can round-trip through JSON for transport/persistence.
