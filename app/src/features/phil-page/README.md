---
surface: phil-page
purpose: Let a workspace member or admin see Phil's platform and agent connections, guardrails, role-scoped activity, and conversations with live operating indicators on one page of action cards.
audience: operator
status: partial
authority: >-
  No table of its own; every read and write goes through RLS or phil-ops, verified on
  production by object 2026-11-22. Needs you reads phil_work_items under phil_work_items_select
  (an active nonprofit_team seat) and Working now reads phil_jobs under "Phil jobs readable by
  nonprofit team", with Stop/Cancel routed through phil-ops job-cancel / actor-stop (server-verified
  active owner, admin, or executive_director seat, scoped to nonprofit_id and audited in audit_logs).
  Guardrails reads phil_org_guardrails through phil-ops guardrails-get (any active seat) and updates
  Pause Phil and Auto ceilings through phil-ops guardrails-set (server-verified leadership seat +
  audit_logs). Activity reads phil_turns (including user_id) under "Org admins can read their own
  Phil turns" (an active seat whose operator role is owner or admin, or a tier 0 to 1 team role),
  which canReadTurnLog mirrors so nobody else is shown an empty log. Doors reads the outside-agents
  switch through phil-ops agent-access-get (any member) and the key list through listPhilApiKeys
  (approvers only, asked only by leadership). Access reads nonprofit_programs and
  program_field_channels through @api under their own org-membership RLS, only while Field crew is
  open, and lists the team roster the workspace already loaded. The page itself is dark behind the
  phil.manage_page capability (D-2026-10-06a).
reads:
  - '@features/agent-tasks (public.phil_work_items and public.phil_jobs, through agentTaskFeed)'
  - '@api agentTaskFeed.listAgentJobs (public.phil_jobs.progress, capped at 50)'
  - '@api philTranscriptsApi.listOrgTranscripts (public.phil_turns including user_id and answer, twenty per page, admins only)'
  - '@api intelligenceApi.listConversations (public.phil_conversations scoped to user_id and nonprofit_id)'
  - '@api intelligenceApi.getPhilGuardrails, getAgentAccess, and listPhilApiKeys (phil-ops)'
  - '@api programsApi.list and programFieldChannelsApi.list (public.nonprofit_programs, public.program_field_channels.active; Access > Field crew only)'
  - '@contexts/WorkspaceDataContext team (public.nonprofit_team active seats, already loaded by the workspace)'
  - '@api loopHeartbeatApi.listRecent (public.prod_truth_heartbeat loop:* and loop-ui:* rows, newest 200 with an exact total; readable only by platform admins under prod_truth_heartbeat_platform_admin_read_loop, migration 20261202141410; Loop health card, Mind Light staff only)'
writes:
  - '@api intelligenceApi.updatePhilGuardrails (phil-ops guardrails-set -> public.phil_org_guardrails + public.audit_logs, leadership only)'
  - '@api intelligenceApi.cancelPhilJob (phil-ops job-cancel / actor-stop -> public.phil_jobs / public.phil_actor_states + public.audit_logs, leadership only)'
upstream: [agent-tasks, phil, widgets]
downstream: [dashboard]
information_budget:
  primary: 'Active now: where Phil is active (each door and when it was last used), the last hour of conversations, and what waits on a person, each with a door to where it is decided.'
  secondary:
    - 'Active now: what Phil is running now, with leadership stop/cancel controls'
    - 'Access: who can reach Phil by group; a group opens its people (staff), its programs and field lines (field crew), or why it is not connected (supporters)'
    - "Activity: each turn opens what was asked, Phil's full reply, its label and reason, door, time to reply and records read; label filter pills, voice fragments grouped, automatic health checks hidden by default; owners and admins only"
  deferred:
    - 'Guardrails: Pause Phil and the Auto ceilings'
    - 'Active now, Mind Light staff only: Loop health, the newest pass, fail or not built result of every hourly loop-proof step, its time and first-text speed, marked stale after 2 hours'
    - 'Deciding a waiting item: its domain workspace or Home > What Phil ran (home:phil), on the governed path'
    - Older turns, behind Show more turns
    - 'Inviting a person by text: needs a backend, a later cell'
proven_by:
  - 'src/features/phil-page/philPageModel.test.ts'
  - 'src/features/phil-page/philPageTabModel.test.ts'
  - 'src/features/phil-page/philPageActivity.test.ts'
  - 'src/features/phil-page/philPageNow.test.ts'
  - 'src/features/phil-page/philPageAccessModel.test.ts'
  - 'src/features/phil-page/usePhilFieldLines.test.ts'
  - 'src/features/phil-page/PhilActiveNowTab.test.tsx'
  - 'src/features/phil-page/PhilAccessTab.test.tsx'
  - 'src/features/phil-page/PhilActivityTab.test.tsx'
  - 'src/features/phil-page/PhilTurnPanel.test.tsx'
  - 'src/features/phil-page/PhilPage.test.tsx'
  - 'src/features/phil-page/philActionCardFaces.test.ts'
  - 'src/features/phil-page/PhilPageCards.test.tsx'
  - 'src/features/phil-page/PhilGuardrailsCard.test.tsx'
  - 'src/features/phil-page/PhilActivityCard.test.tsx'
  - 'src/features/phil-page/PhilReachCards.test.tsx'
  - 'src/features/phil-page/philLoopHealth.test.ts'
  - 'src/features/phil-page/PhilLoopHealthCard.test.tsx'
  - 'src/api/domains/loopHeartbeat.test.ts'
  - 'src/features/phil-page/PhilTabBody.test.tsx'
  - 'src/features/phil-page/philPageAccess.test.tsx'
  - 'src/features/dashboard/v8-rail/V8RailFooter.test.tsx'
  - 'supabase/functions/tests/phil-ops-guardrails.test.ts'
---

# Phil page

`phil:overview` inside the `phil` tab, opened from the Phil row in the rail's
lower group. Bare `phil` stays the full-page conversation, so every Ask Phil
handoff lands where it always did (founder decision 2026-11-13, "Separate page").

Dark until a profile or team seat carries `phil.manage_page`. Without it the
rail shows no Phil row and `phil:overview` opens the conversation.

Four secondary pills: Active now, Access, Activity, Guardrails. The active pill
lives in `?tab=` as `phil:overview:<pill>` (`access`, `activity`, `guardrails`);
Active now keeps the bare `phil:overview`, so every existing link still lands
on it. The tablist takes the arrow keys, Home and End.

Not here yet, because no backend exists for them: the supporter door and Slack.
