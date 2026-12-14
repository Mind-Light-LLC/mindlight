# Grant editor (feature-local)

Feature-local orientation for the section editor opened on a saved `nonprofit_grants` row. **For the full grants architecture** (three surfaces, shared data model, Phil integration), see [`docs/engineering/GRANTS_WORKSPACE.md`](../../../../docs/engineering/GRANTS_WORKSPACE.md). For Phil wiring rules, see [`docs/engineering/PHIL_PIPELINE.md`](../../../../docs/engineering/PHIL_PIPELINE.md).

## Scope

`GrantDocumentEditor` is the full-screen section editor. It is **one of three** grant writing surfaces; if you need the wizard or the NOFO-driven task workspace, see the top-level doc.

## Layout

Three panes, opened as a fixed full-screen layer (`zIndex: 10000`):

- **Left (`LeftSectionNav`)** — section navigator with status badges and word counts.
- **Center (`EditorCanvas`)** — TipTap-based rich text editor bound to the active section.
- **Right (`RightPanel`)** — Phil chat + organizational context library with tabs.

Entry point: [`index.tsx`](./GrantDocumentEditor/index.tsx) → orchestrates via [`useGrantDocumentLogic`](./GrantDocumentEditor/hooks/useGrantDocumentLogic.tsx).

## State / persistence

- Content is stored as JSONB on `nonprofit_grants.content`, keyed by `section_id`.
- Auto-save debounced at **2 seconds**; shows "Saving..." and last-saved timestamp in the top bar.
- Section status derives from word count + manual toggles; surfaced in `LeftSectionNav`.

## Phil integration

- Phil chat in the right panel calls **`intelligenceApi`** (canonical surface; see [PHIL_SPEC.md](../../../../docs/engineering/PHIL_SPEC.md)). Chat routes to `phil`; every non-chat action routes to `phil-ops`.
- Older docs referred to a "`phil-assist` edge function", and to `phil-api` with `action=assist`. Neither exists: `phil-api` was deleted in `b22f471cf` and `assist` was a v1 action.
- Context library auto-loads from Supabase (`nonprofit_outputs`, `nonprofit_strategy`, `nonprofit_goals`, `nonprofit_team`) and provides one-click insertion into the active section.

## Tables read/written

| Table                | Access                   | Notes                            |
| -------------------- | ------------------------ | -------------------------------- |
| `nonprofit_grants`   | read + write (auto-save) | `content` JSONB keyed by section |
| `nonprofit_outputs`  | read                     | context library                  |
| `nonprofit_strategy` | read                     | context library                  |
| `nonprofit_goals`    | read                     | context library                  |
| `nonprofit_team`     | read                     | capacity statements              |

## Change checklist

- `npm run lint`
- `npm run modularity:gate`
- `npx tsc --noEmit`
- Hook tests around save/load flow in `useGrantDocumentLogic`
- If you add a Phil call, go through `intelligenceApi` - never `supabase.functions.invoke('phil', ...)` directly.
