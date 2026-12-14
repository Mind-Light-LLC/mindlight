---
surface: organizational-knowledge-hub
purpose: Give an authorized nonprofit operator a current, source-linked record of what Mind Light knows about the organization.
audience: operator
status: partial
authority: "Authenticated nonprofit_team membership is required by phil-ops memory reads through getAuthenticatedActor(..., 'viewer'); production policy readback is UNVERIFIED in this workspace."
reads:
  - '@api/domains/intelligence'
  - '@api/domains/memoryExport'
  - 'public.phil_memory_entries'
  - 'public.phil_memory_documents'
  - 'public.nonprofit_team'
  - 'public.nonprofit_programs'
  - 'public.nonprofit_grant_applications'
writes:
  - 'supabase/functions/phil-ops memory-promote, memory-update, and memory-document-save actions'
upstream: [files, phil, team, widgets]
downstream: [home, org-record, phil]
information_budget:
  primary: The current organization record, including its editable About description, with every claim tied to its source.
  secondary:
    - Suggested facts that need human confirmation
    - Corrections or gaps that need human review
    - Recent changes to the organization record
  deferred:
    - Superseded and removed versions
    - Full audit detail
    - Quota, JSON-LD, Markdown, and PDF exports
proven_by:
  - src/features/home/today/TodayMemory.test.tsx
  - 'src/features/knowledge-hub/KnowledgeHub.test.tsx'
  - 'src/features/knowledge-hub/body-of-knowledge/useBodyOfKnowledge.test.ts'
  - 'src/features/knowledge-hub/memories/useMemoriesData.test.ts'
  - 'npm run schema:gate'
---

# Knowledge Hub

The Organizational Knowledge Hub: one multi-tab modal surface (shared `Modal` +
`LiquidTabs`) opened from the Brain icon on the dashboard Home and from the
Phil workspace tools sheet. It is the human-facing window into the same
substrate Phil uses.

Tabs:

- **Body of Knowledge** (`body-of-knowledge/`): a roster of clickable entities
  (people, programs, grants, identity, notes) composed from live typed sources
  plus promoted memories. Clicking an entity opens a memory-first page about
  it. Editable About narrative and Markdown/PDF export still sit on the same
  tab. Funding is aggregates plus grant pipeline rows; donor PII never enters
  this tab or its exports.
- **Audit log** (`audit/`): org-wide "who did what, with what output" feed over
  `phil_governance_events` + `public.audit_logs` via the paginated `phil-ops`
  actions `org-activity-list` / `org-activity-detail` (`orgActivityApi`).
  Internal reasoning/thinking is excluded server-side by allowlist projection.
  The Pending filter carries the approve/reject queue; Mine scopes to the
  viewer.
- **Memories** (`memories/`): the layered memory view (facets,
  Confirm/Correct/Forget, provenance filter, quota meter) with the
  candidate-confirm flow merged in.

Rules:

- Import only via `index.ts` (`@features/knowledge-hub`); no deep imports.
- Data access goes through `@api` barrels and `teamApi` from `@features/team`.
- Navigation accents/icons come from the `@features/phil` barrel
  (`WORKSPACE_NAV_ITEMS`, `DASHBOARD_TAB_ACCENTS`, `accentForTab`); call them
  inside functions, never at module top level (barrel cycle safety).
- Warm-paper card tokens live in `knowledgeHubTokens.ts`; no hardcoded hex in
  components.

Replaced (deleted 2026-07-05): `PhilMemoryModal/`, `PhilMemoryCandidatesModal`,
`philMemoryCandidates/`, `HomeSideRail`.

## Organization scope and refresh behavior

Every hub session is keyed by `nonprofitId`. Existing `phil-ops` read actions
require a viewer in that organization, and document/memory changes retain their
server-side approver checks. The UI permission flag is not an authorization
boundary. Live deployed policies were not inspected for this repair.

| Change                              | Current record                                                                                           | Durable memory / About                                                                                                                                                           |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Team member added or changed        | Fetched when Memory opens; shows active people's positions, department, bio and reporting relationships. | Membership events are privacy-limited. The Trail projector deliberately does not create a permanent named person-memory.                                                         |
| Program added or status changed     | Fetched when the record tab mounts or retries.                                                           | Corresponding Trail events have source-linked semantic-memory templates, processed by consolidation.                                                                             |
| Mission, grant or campaign activity | Canonical mission/grant fields refresh on read.                                                          | Selected events have deterministic memory templates; inferred generalizations remain candidates.                                                                                 |
| Conversation with Phil              | Independent of the organization cards.                                                                   | Per-turn capture and nightly consolidation can produce reviewable facts and procedures.                                                                                          |
| About paragraph edited              | Saved as an organization-scoped memory document.                                                         | A saved document changes through Edit or Recompile, not automatically after a team/program edit. With no saved document, the read action composes a draft from approved entries. |

These reads are snapshots, not a realtime subscription. The nightly job is
configured in source for 04:10 UTC; deployed scheduling and successful runs are
UNVERIFIED. Event projection is selective, not a complete copy of every record
change. Donations and file uploads deliberately do not become one memory each.

Source owners:

- `useKnowledgeHubController.ts` and `body-of-knowledge/useBodyOfKnowledge.ts`: session identity and canonical readers.
- `supabase/functions/_shared/philGovernanceActionHandlers.ts`: authenticated memory reads and governed mutations.
- `supabase/functions/_shared/philGovernanceActionHandlers/memoryDocuments.ts`: About read, edit and compile behavior.
- `supabase/functions/_shared/philMemoryTrailProjector.ts`: supported event projections and privacy exclusions.
- `supabase/functions/_shared/philMemoryConsolidation.ts`: event projections, conversation inference and candidate writes.
- `supabase/migrations/20260716024500_phil_memory_consolidation_cron.sql`: intended schedule, not proof of operation.
- `supabase/functions/phil/lib/memoryPort.ts`: organization/visibility-scoped recall; current active/approved facts only, bounded by expiry and supersession.

## Living organization page direction

Keep a short, editable overview followed by programs/services, responsible
people, funding commitments, and outcomes with their evidence. Show recent
changes and missing/disputed facts alongside that record. Put full history,
recall layers and storage controls behind secondary actions.

Use canonical records as facts and reviewed paragraphs as their readable
presentation. Program descriptions should come from the program record; the
current summary reader exposes status, focus, budget and people-served fields,
not the full program description. Generated prose should be a proposed revision
with source links and human review before saving. Each material claim should
show its source and last verified date; confidence belongs to inferred claims.
Never turn an unmeasured count into proven impact or publish private team facts.
