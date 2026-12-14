/**
 * A whole Team page of data with nothing read, for tests and the preview page: five
 * teammates (three can approve), one person listed with no account, a board with work in
 * three stages, routing with one vacant seat, and a record with a confirmed chief executive
 * and a board chair read from a filing. Every read is ready. Pure; a fresh copy every call.
 */
import type {
  BoardTaskRow,
  BoardWorkItemRow,
  FieldProposal,
  OrgAssertionRow,
  OrgCapabilityRouteRow,
  TeamInvitation,
} from '@api';
import {
  seatIdForMember,
  type TeamRosterRow,
} from '../../internal/components/routing/routingModel';
import { readOf, type TeamPageData } from './teamPageData';

const ORG = 'org-fixture';
/** A seat a route still names and nobody holds. */
const VACANT_SEAT = `${ORG}:seat-volunteer-lead`;

/** The moment the fixture is read at, so a waiting card's window has not passed. */
export const TEAM_FIXTURE_NOW = new Date('2026-11-16T18:00:00Z');
/** The viewer: Maya Ortiz, the executive director. */
const VIEWER = 'profile-team-maya';

function member(id: string, fullName: string, role: string, title: string): TeamRosterRow {
  return {
    id,
    profile_id: `profile-${id}`,
    role,
    status: 'active',
    job_title: title,
    profiles: { full_name: fullName },
  };
}

function team(): TeamRosterRow[] {
  return [
    member('team-maya', 'Maya Ortiz', 'executive_director', 'Executive director'),
    { ...member('team-dana', 'Dana Kim', 'staff', 'Finance manager'), operator_role: 'approver' },
    member('team-grace', 'Grace Okafor', 'board_member', 'Board chair'),
    member('team-leo', 'Leo Park', 'staff', 'Program director'),
    member('team-ivy', 'Ivy Chen', 'staff', 'Development associate'),
    // Listed on the public staff page, with no account yet.
    { id: 'team-sam', profile_id: null, role: 'staff', status: 'pending', full_name: 'Sam Rivera' },
    member('team-noor', 'Noor Haddad', 'volunteer', 'Volunteer'),
  ];
}

function invitation(id: string, status: TeamInvitation['status']): TeamInvitation {
  return { id, nonprofit_id: ORG, email: `${id}@example.org`, role: 'staff', status };
}

function task(id: string, title: string, assignee: string, status: string): BoardTaskRow {
  return {
    id,
    nonprofit_id: ORG,
    assigner_profile_id: VIEWER,
    assignee_profile_id: `profile-${assignee}`,
    title,
    body: null,
    status,
    work_item_id: null,
    due_date: null,
    priority: 'medium',
    created_at: '2026-11-12T17:00:00Z',
    updated_at: '2026-11-12T17:00:00Z',
    completed_at: null,
  };
}

/** Named to an approver it waits for approval. With none it is already done. */
function workItem(id: string, title: string, capability: string, approver: string | null) {
  const item: BoardWorkItemRow = {
    id,
    nonprofit_id: ORG,
    capability_key: capability,
    title,
    description: null,
    status: approver ? 'pending_approval' : 'executed',
    priority: 'medium',
    approval_route: approver ? { approverTeamMemberId: approver } : null,
    requested_by: null,
    assigned_to: null,
    approved_by: null,
    approved_at: null,
    rejected_at: null,
    executed_at: null,
    resolution_note: null,
    escalation_at: approver ? '2026-11-18T18:00:00Z' : null,
    decided_out_of_route: null,
    entity_version: 1,
    observed_clock: null,
    created_at: '2026-11-15T17:00:00Z',
    updated_at: '2026-11-15T17:00:00Z',
  };
  return item;
}

function route(key: string, approverSeat: string | null, approval = true): OrgCapabilityRouteRow {
  return {
    nonprofit_id: ORG,
    capability_key: key,
    owner_position_id: null,
    approver_position_id: approverSeat,
    escalation_position_id: null,
    backup_position_id: null,
    status: 'active',
    metadata: { requires_approval: approval, window_hours: 48 },
    updated_at: '2026-11-10T17:00:00Z',
  };
}

function fact(role: string, name: string, provided: boolean, startDate?: string): OrgAssertionRow {
  return {
    id: `fact-${role}`,
    nonprofit_id: ORG,
    field_key: `governance.${role}`,
    value_scalar: name,
    value_structured: startDate ? { personName: name, startDate } : { personName: name },
    valid_from: '2023-07-01T00:00:00Z',
    valid_to: null,
    recorded_at: '2026-10-01T00:00:00Z',
    source_system: provided ? 'workspace' : 'irs_990',
    provided_or_inferred: provided ? 'provided' : 'inferred',
    verification_level: provided ? 'self_attested' : 'unverified',
    superseded_by: null,
    supersession_reason: null,
  };
}

function fieldProposal(
  id: string,
  summary: string,
  workerName: string,
  occurredAt: string,
): FieldProposal {
  return {
    id,
    nonprofit_id: ORG,
    program_id: 'prog-1',
    channel_id: 'chan-1',
    message_id: `msg-${id}`,
    kind: 'outcome_report',
    proposed: {
      summary,
      suggestedValue: 18,
      suggestedUnit: 'families',
      metricName: null,
      occurredAt,
    },
    evidence: {
      body: summary,
      mediaUrl: null,
      phone: null,
      workerName,
      channel: 'sms',
      derivation: 'text',
    },
    confidence: 'medium',
    status: 'pending',
    created_at: occurredAt,
  };
}

export function teamPageFixture(overrides: Partial<TeamPageData> = {}): TeamPageData {
  const ready = readOf(false, null);
  const seat = (teamMemberId: string) => seatIdForMember(ORG, teamMemberId);
  return {
    nonprofitId: ORG,
    userId: VIEWER,
    team: team(),
    invitations: [invitation('invite-1', 'pending'), invitation('invite-2', 'accepted')],
    board: {
      tasks: [
        task('task-runway', 'Review FY26 restricted fund runway', 'team-dana', 'open'),
        task('task-weingart', 'Draft the Weingart interim report', 'team-leo', 'open'),
      ],
      workItems: [
        workItem('item-receipt', 'Tax receipt and thank-you', 'donors.outreach', 'team-maya'),
        workItem('item-expense', 'Reimburse the venue deposit', 'finance.expense_approval', 'team-dana'),
        workItem('item-reclass', 'Reclassify the Arts Council tranche', 'finance.reporting', null),
      ],
    },
    pendingOutbound: 1,
    routing: {
      positions: [],
      assignments: [],
      routes: [
        route('finance.expense_approval', seat('team-dana')),
        route('finance.reporting', seat('team-maya')),
        route('grants.submission', seat('team-maya')),
        // Leo holds the seat and cannot decide yet: his role is below the approver floor.
        route('grants.reporting', seat('team-leo')),
        route('donors.outreach', null, false),
        route('volunteers.approvals', VACANT_SEAT),
        route('campaigns.publish', seat('team-maya')),
        route('team.members.manage', seat('team-maya')),
      ],
    },
    orgRecordVisible: true,
    orgFacts: [
      fact('chief_executive', 'Maya Ortiz', true, '2021-03-01'),
      fact('chairperson', 'Grace Okafor', false),
    ],
    fieldReportsEnabled: true,
    fieldReports: [
      fieldProposal(
        'proposal-pantry',
        'Distributed 18 pantry boxes',
        'Mateo Alvarez',
        '2026-11-16T15:00:00Z',
      ),
      fieldProposal(
        'proposal-intake',
        'Completed 4 intake check-ins',
        'Priya Nair',
        '2026-11-15T19:00:00Z',
      ),
    ],
    reads: { board: ready, routing: ready, orgRecord: ready, fieldReports: ready },
    retry: () => undefined,
    ...overrides,
  };
}
