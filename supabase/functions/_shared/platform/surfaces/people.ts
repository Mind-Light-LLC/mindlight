/**
 * Donors and Team surfaces (Edge / Deno runtime).
 *
 * Both areas are describable in the workspace atlas today but neither has a
 * `PHIL_FEATURE_ACCESS` entry of its own, which is why `donor-add` ended up
 * filed under Finance and Team's two writes sat on a feature key with no
 * sub-tab detail. Placing each write on the surface a user would actually
 * perform it from changes no enforcement outcome (the lookup is a flat scan)
 * and makes the honest-refusal text specific enough to be useful.
 *
 * Sub-tab ids mirror `donors/DonorsView.tsx` and `team/TeamView.tsx`.
 */

import { surface, type PlatformSurface } from '../surfaceTypes.ts';
import { connectorSurfaceWrites } from '../../world-model/registry/connectorWriteCapabilities.ts';

export const DONOR_SURFACES: readonly PlatformSurface[] = [
  surface('donors', {
    label: 'Donors',
    line: 'Donor workspace: the donor list with giving history and donation records for stewardship follow-up.',
    visible: true,
    navigable: true,
    read: 'full',
    // Connector CRM writes (constituents, gifts, opportunities), generated.
    writes: [...connectorSurfaceWrites('donors')],
  }),
  surface('donors:today', {
    label: 'Today',
    line: 'The stewardship work waiting today: gifts to thank and donors to follow up.',
    visible: true,
    navigable: true,
    read: 'full',
    writes: [],
  }),
  surface('donors:directory', {
    label: 'Directory',
    line: 'Every donor with their giving history.',
    visible: true,
    navigable: true,
    read: 'full',
    writes: [
      { action: 'donor-add', level: 'confirm', executor: 'assistant_action' },
      // `CanonicalActions.create_contact` is marked AI-safe by the platform but
      // has no Phil path wired, so the honest level is 'none' rather than a
      // capability Phil would try and fail to use.
      {
        action: 'create_contact',
        level: 'none',
        reason:
          'Adding a CRM contact is not wired up for Phil yet. You can add one in Donors, Directory.',
      },
    ],
  }),
  surface('donors:segments', {
    label: 'Segments',
    line: 'Donor groupings by giving behavior.',
    visible: true,
    navigable: true,
    read: 'full',
    writes: [],
  }),
  surface('donors:briefs', {
    label: 'Donor Briefs',
    line: 'Prepared background on a donor ahead of a conversation.',
    visible: true,
    navigable: true,
    read: 'full',
    writes: [],
  }),
  surface('donors:activity', {
    label: 'Sent & Pending',
    line: 'Stewardship messages sent and still waiting to go out.',
    visible: true,
    navigable: true,
    read: 'full',
    writes: [],
  }),
];

export const TEAM_SURFACES: readonly PlatformSurface[] = [
  surface('team', {
    label: 'Team',
    line: 'Team workspace: members, roles, and invitations.',
    visible: true,
    navigable: true,
    read: 'full',
    writes: [],
  }),
  surface('team:chat', {
    label: 'Team',
    line: 'Conversation between the people in the workspace.',
    visible: true,
    navigable: true,
    read: 'scoped',
    writes: [],
  }),
  surface('team:phil', {
    label: 'Phil',
    line: 'The Phil conversation, alongside the team chat.',
    visible: true,
    navigable: true,
    read: 'full',
    writes: [],
  }),
  surface('team:directory', {
    label: 'Staffing',
    line: 'Who is on the team, what each person does, and who has been invited.',
    visible: true,
    navigable: true,
    read: 'full',
    writes: [
      { action: 'team-invite', level: 'approve', executor: 'assistant_action' },
      { action: 'member-task-assign', level: 'approve', executor: 'assistant_action' },
      // The coordination loop's one Phil-side write: the drafted confirmation a
      // named approver sends from Team, Approvals. `confirm`, never delegable.
      { action: 'draft_volunteer_confirmation', level: 'confirm', executor: 'edge_action' },
    ],
  }),
];
