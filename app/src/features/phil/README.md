---
surface: phil
purpose: Take work off an operator's plate against their own records, and show what it has already prepared for them.
audience: operator
status: partial
# Declared by the baseline policy "Team can read phil work items": SELECT is
# gated on membership in `nonprofit_team` for the row's nonprofit_id, at ANY
# tier, not on `nonprofit_team_role_tier()`. This is the MIGRATION text, not a
# live introspection; `security-truth` has not been run against prod for this
# surface, and prod is known to carry at least one RLS fix that exists in no
# migration. Treat as declared, not proven.
authority: membership in public.nonprofit_team for the row's nonprofit_id (any tier)
reads:
  - '@api agentTaskFeed.listAgentWorkItems'
  - 'public.phil_work_items'
writes:
  - 'supabase/functions/phil'
# Derived from real imports by surfaces:gate, not typed from memory. The first
# pass here listed [auth, org-record, home, agent-tasks] and the gate rejected
# it: `agent-tasks` is reached through the @api barrel rather than the feature,
# and seven genuine edges were missing. `home` came off after the bundle gate
# showed that importing its barrel for two pure functions pulled HomeView and
# the Trail spine into Phil's chunk; the derivations moved to `@lib/needsYou`
# and the edge went with them. This list is the measured one.
upstream:
  [
    artifacts,
    billing,
    discovery-public,
    feature-flags,
    files,
    financials,
    flags,
    knowledge-hub,
    skills,
    surfaces,
    voice,
    widgets,
  ]
downstream: [dashboard]
information_budget:
  primary: What is already waiting on you, and what you can hand Phil next.
  secondary:
    - What Phil does in the window you are standing in
    - The records Phil consulted, cited back
    - What Phil staged that it cannot run without your approval
  deferred:
    - The full agent-task ledger (the Tasks surface owns it)
    - Conversation history browsing (the sidebar owns it)
    - Usage and billing detail (billing owns it)
proven_by:
  - 'src/features/phil/components/PhilEmptyState.test.tsx'
  - 'src/features/phil/components/PhilFirstRunOnboardingCard.test.tsx'
  - 'src/features/phil/components/PhilRestingBrief.test.tsx'
  - 'src/features/phil/side-portal/sidePortalArtifactDoc.test.ts'
  - 'src/features/phil/side-portal/SidePortalArtifactGovernanceBar.test.tsx'
  - 'src/features/phil/side-portal/sidePortalModel.test.ts'
  - 'src/features/phil/side-portal/SidePortalLiveDraftView.test.tsx'
  - 'src/features/phil/side-portal/useSidePortalOrgArtifacts.test.ts'
  - 'src/features/phil/side-portal/WorkspaceSidePortal.test.tsx'
  - 'src/lib/needsYou/homeBrief.test.ts'
---

# Phil

The in-product AI assistant feature. Canonical Edge backend is [`supabase/functions/phil/`](../../../supabase/functions/phil/index.ts). `phil-v1`, `phil-v2`, `phil`, `phil-api`, and `phil-job-runner` are retired.

## Architecture

Phil is a ReAct-based aware agent built over [`supabase/functions/_shared/philV3/mod.ts`](../../../supabase/functions/_shared/philV3/mod.ts) with:

- **Identity**: canonical `PHIL_IDENTITY` persona threaded into LLM system-prompt sites
- **ReAct loop**: `runAwareTurn` with in-turn retrieval via read tools (`get_programs`, `get_grants`, `get_finances`, `search_knowledge`, etc.)
- **Cite-or-strip verification**: factual org claims must carry citations; uncited claims are stripped and logged on `phil_turns`
- **Governed writes**: write actions use propose -> validate -> approve -> audit flow
- **Memory**: four-layer substrate (working, episodic, semantic, procedural) with `match_phil_knowledge_chunks` RPC
- **Providers**: Mind Light's Gemma 4 31B Multi-LoRA stack (`phil-31b-router`, `phil-31b-lam-ops`, `phil-31b-drafter`) over the vLLM OpenAI-compatible seam (`openaiCompat.ts`), routed by tier in `routing.ts`

Edge backend: `supabase/functions/phil/` (canonical single live engine; `phil` is retired).

## Entry points

- `PhilView.tsx` (route: dashboard tab `phil`; also embedded inside other workspace tabs)
- `PhilWorkspaceSidebar` (left rail conversation list, exposed via the barrel for workspace shells)
- Programmatic session caller in `runtime/assistantSession.ts` (`requestPhilTacticalShapedForClient`) invoking the canonical session path

## Internal structure

- `components/`: chat surfaces, action cards, citation pills, spreadsheet uploader, `chat-sidebar/`, `composer/`, `draftBundle/`, `philDomainIntake/`, `philMemoryCandidates/`, `PhilMemoryModal/`, and `PhilWorkingStatus/`
- `runtime/`: session orchestration (`assistantSession.ts`, `assistant-session-shared/`), envelope normalization, job/artifact registries, UI action bus, mode catalog, personalization
- `lam/`: `TaskAction` schema, closed catalogs, validators, client merge runtime, dry-run executor, mapping (see `lam/README.md`)
- `hooks/`: send-handler pipeline, job stream merge, live tool steps, settings, error recovery
- `contexts/`: `PhilStateContext`, `PhilConversationsContext`, `WorkspacePhilSignalsContext`, conversation storage and types
- `shell/`: workspace sidebar and navigation manifests
- `side-portal/`: docked workspace Side Portal for artifacts, documents, workspace files, and run outputs: live Phil drafting stage (`SidePortalLiveDraftView`, `useSidePortalLiveStream`), shared versioned `org_artifacts` spine with FNV-1a citation seals (`sidePortalArtifactDoc`, `useSidePortalOrgArtifacts`), connected email and governed outbound send controls, and run trace log
- `domain/`: `philDomainRegistry` and domain metadata
- `workBuilder/`: report and artifact builder (`PhilReportDraftV1`)
- `feedback/`, `router/`, `voice/`, `constants/`, `context-menu/`, `utils/`: feedback API, intent routing, voice playback, typewriter and LAM flags, context menus, helpers

## Imports

Use the barrel: `import { X } from '@features/phil'`. Do not import deeper than the feature root from other features.

## Related docs

- [`docs/engineering/PHIL_HARNESS.md`](../../../docs/engineering/PHIL_HARNESS.md) (evaluation, telemetry, and governed alignment)
- [`docs/engineering/PHIL_RUNBOOK.md`](../../../docs/engineering/PHIL_RUNBOOK.md) (operations, alerts, and rollback)
- [`src/features/phil/lam/README.md`](./lam/README.md) (TaskAction contract)
- [`supabase/functions/_shared/lam/README.md`](../../../supabase/functions/_shared/lam/README.md) (Edge LAM parity)
- [`docs/engineering/DATA_CONTRACT.md`](../../../docs/engineering/DATA_CONTRACT.md) (canonical schema and governance invariants)
