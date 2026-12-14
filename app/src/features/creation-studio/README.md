# creation-studio

The record-agnostic Blueprint sheet pattern kit. One reusable, Apple-lens
guided glass sheet that replaces blank creation forms across the workspace: a
"Why now" strip built only from real workspace data, a type-aware composer where
every input matches its data type, and a live in-sheet preview of the actual
workspace record card.

## What lives here

- `BlueprintSheet`: the two-pane GlassSheet scaffold (accent header, Why now
  slot, composer slot, in-sheet preview pane, single primary action). Right
  sheet on desktop, bottom sheet under 640px with the preview collapsed below
  the composer.
- `WhyNowStrip`: real workspace facts plus up to three suggestion chips.
  Returns null when there are no real facts. Never renders placeholders.
- `controls/`: the typed inputs: `CurrencyField` (org-scaled snap-point slider
  plus a synced, locale-formatted field), `DateField` (preset chips plus a
  picker), `CountField` (stepper), `CategoryChipField` (single-select chips),
  `ProvenanceChipRow` (the closed five-driver provenance vocabulary), and the
  pure `deriveFinancialScale`.
- `types.ts` and `contractHelpers.ts`: the shared `DraftContract` shape, the
  five-driver provenance union, and pure validators.

## Adding a record type

`BlueprintSheet` is the creation-modal standard. Programs, Campaigns and
Volunteer opportunities all create through it, and Events converges onto it.
**Adding a record type never means writing a new sheet.** Supply four things and
the chrome comes free:

1. **A draft contract** (`<record>DraftContract.ts`, PURE TS) — `empty`, `parse`,
   `check`, and a `to*Data` that emits whatever the save path consumes. One
   validation pass before the write, never a `canProceed` per step.
2. **A composer** — `ComposerSection` groups over the typed controls. Heavy or
   defaulted sections take `defaultOpen={false}`; their filled count still reads.
3. **A preview** — the record's REAL card, inert, mapped from the draft. Not a
   second card recipe: if the preview and the card can disagree, they will.
4. **A completion list** — the fields the progress rail measures, via
   `draftCompletion`. Mark the ones the contract requires as `required` so the
   rail cannot read as nearly done while the save is still blocked.

What the sheet owns, so no record type has to decide it again: side and vertical
padding, the accent rule and title, the two-pane composer/preview split and its
1.6/1 ratio, the sticky preview, the "Why now" slot under the preview, the error
region, the progress rail, the single primary action, and the switch to a bottom
sheet under 640px.

The accent is always the workspace the sheet was opened from, passed in by the
caller from `DASHBOARD_TAB_ACCENTS`. A campaign opened inside a program is that
program's colour end to end, including the progress rail. Nothing here is gold
unless the workspace is.

## Rules

- Imports NOTHING from other features. Each record type wires the kit up on its
  own side (Programs in `features/programs/blueprint`), so there is no barrel
  cycle.
- `types.ts` and `contractHelpers.ts` stay PURE TS: no React, no `@api`, no
  browser globals (no `window` / `document` / `crypto` / `Intl`). They are
  mirrored to the Edge `_shared` layer by the Phil staged-creation companion
  spec, so they must be a clean copy. `Intl` and the DOM belong in the `.tsx`
  controls and hooks only.
- Import via the `@features/creation-studio` barrel; no deep imports.
- The accent is always supplied by the caller (from
  `DASHBOARD_TAB_ACCENTS`), never hardcoded here.
