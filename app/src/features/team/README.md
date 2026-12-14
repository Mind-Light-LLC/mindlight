---
surface: team
purpose: Coordinate with teammates in real-time channels and manage who holds a seat, role, and approval route in the organization.
audience: staff
status: partial
authority: is_member_of_tenant(auth.uid(), nonprofit_id) on team_chat_channels, team_chat_messages, and nonprofit_team
reads:
  [
    public.team_chat_channels,
    public.team_chat_messages,
    public.nonprofit_team,
    public.nonprofit_volunteers,
  ]
writes:
  [
    public.team_chat_channels,
    public.team_chat_messages,
    public.nonprofit_team,
    public.nonprofit_invitations,
  ]
upstream: [agent-tasks, feature-flags, field-reports, outbound, phil, skills, volunteers, widgets]
downstream: [dashboard, phil]
information_budget:
  primary: Active channel or direct message thread with file and cloud-link attachments.
  secondary:
    - Channel and direct-message switcher with unread counts
    - Staffing and volunteer rosters with role, approval scope, and iMessage verification status
    - Approval routing and board queues (with outbound approvals folded into Waiting for approval)
  deferred:
    - File attachment modal (Computer upload up to 100 MB, Mission Files, Cloud Link)
    - Member directory modal and workspace section access editor
proven_by:
  [
    src/features/team/TeamView.routing.test.tsx,
    src/features/team/internal/components/chat/FileSelectionModal.test.tsx,
  ]
---

# Team

The organization's people hub: Team chat, the staffing directory, the volunteer
operations group folded in from the standalone Volunteers tab, and Approvals
(Field reports, Routing, and the stage Board with outbound approvals). Phil
threads moved to the Chats workspace (`team:phil` aliases to `chats`).

## Entry points

- `TeamView.tsx` (dashboard tab `team`; primary groups: Team chat (`chat`),
  Staffing (`directory`, `volunteers`), Volunteers (`vol-overview`,
  `vol-people`, `vol-opportunities`, `vol-value`, mounted from
  `@features/volunteers`), and Approvals (`field-reports`, `routing`, `board`))
- `SettingsSubtab` (re-exported for the workspace settings hub to embed team
  governance; not reachable from TeamView's own tabs)

## Internal structure

- `internal/components/`: subtab bodies (`DirectorySubtab`, `SettingsSubtab`,
  `ChatSubtab`, `PendingStaffInvites`, `TeamInviteModal`,
  `VolunteerInviteModal`) and nested folders for `access/`, `board/`, `chat/`,
  `directory/`, `orgMap/`, `routing/`, `settings/`.
- Data-family note: the Directory's volunteer table shows invite/allowlist
  rows (`nonprofit_volunteers`, people with workspace access), which is a
  different family from the Volunteers group's roster and opportunities
  (`volunteer_people`, `volunteer_opportunities`, `volunteer_signups`). Do not
  merge them casually.
- `internal/hooks/` and `internal/utils/`: subtab-local hooks and helpers.
- `hooks/`: `useTeamChat` (public team chat hook).
- `utils/`: `openPhilTeamWorkspaceSetup` (Phil-driven setup flow handoff).
- `teamApi.ts`: team-scoped API client. Import it via `@api`, not this barrel
  (re-exporting it here would pull the Team UI tree into every consumer).

## Imports

Use the barrel: `import { X } from '@features/team'`. Do not import deeper
than the feature root from other features.
