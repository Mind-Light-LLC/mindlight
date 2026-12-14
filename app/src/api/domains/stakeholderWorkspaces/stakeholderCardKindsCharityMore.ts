/**
 * Overflow (`moreRooms`) workspace tabs for the Charities (Nonprofit) V8 card catalog:
 * Events, Compliance, and Team. Extracted to keep `stakeholderCardKinds.ts` under 315 lines.
 * Zero `any`, zero em dashes.
 */
import {
  L,
  card,
  customWorkspaces,
  needsYou,
  people,
  room,
  type StakeholderRoomDefinition,
} from './stakeholderCardParts';

const charityCustom2x1 = { ...customWorkspaces, defaultSpan: '2x1' as const };

export const CHARITY_MORE_ROOMS: readonly StakeholderRoomDefinition[] = [
  room('events', 'Events', 'Calendar', 'more', 9, [
    card(
      'publish-shifts',
      'Event and volunteer shift publishing',
      '2x1',
      'Published to volunteers and Corporate CSR partners',
      L.events,
      [
        'No upcoming shifts',
        'Create volunteer shifts and publish open slots to supporters.',
        'Open events',
        'tab:events',
      ],
      {
        actionId: 'charities.events.publish_shifts',
        authority: 'approve',
        documentTitle: 'Published Volunteer Shift and Capacity Roster.pdf',
        documentClause: 'Syncs open capacity to Donor shifts and Corporate CSR rosters.',
        defaultRelayTarget: 'corporate',
      },
    ),
    card(
      'charity-event-rsvps',
      'Fundraising event RSVPs and tickets',
      '2x1',
      'Live registrations, table sponsors, and FMV tax splits',
      L.events,
      [
        'No active events',
        'Launch community events with automated ticket receipts.',
        'Open events',
        'tab:events',
      ],
      { authority: 'auto', defaultRelayTarget: 'donor' },
    ),
    card(
      'charity-qr-checkin-live',
      'On-site QR volunteer attendance',
      '2x1',
      'Verified arrival/departure scans feeding VTO transcripts',
      L.events,
      [
        'No shift live now',
        'Scanned Wallet Passes log verified volunteer hours.',
        'Open events',
        'tab:events',
      ],
      { authority: 'auto', defaultRelayTarget: 'corporate' },
    ),
    card(
      'charity-corp-group-requests',
      'Corporate group shift holds',
      '2x1',
      'Incoming CSR team volunteer requests and matched grants',
      L.shifts,
      [
        'No corporate holds',
        'Partner companies hold group volunteer spots here.',
        'Open events',
        'tab:events',
      ],
      { authority: 'approve', defaultRelayTarget: 'corporate' },
    ),
  ]),
  room('verification', 'Compliance', 'ShieldCheck', 'more', 10, [
    card(
      'track-filings',
      'Compliance and filing readiness',
      '2x1',
      'Form 990, CA AB 488, RRF-1, and grant covenants',
      L.compliance,
      [
        'No overdue filings',
        'Statutory obligations and grant clauses are verified against live packs.',
        'Open compliance',
        'tab:verification',
      ],
      {
        actionId: 'charities.compliance.track_filings',
        authority: 'human_only',
        documentTitle: 'Form 990, CA AB 488, and RRF-1 Officer Readiness Packet.pdf',
        documentClause: 'Human-Only Gate: Legal tax and registry filings require officer sign-off.',
        defaultRelayTarget: 'board',
      },
    ),
    needsYou,
    card(
      'charity-990-part9-preview',
      'Form 990 Part IX live schedule',
      '2x1',
      'Continuous program, admin, and fundraising expense mapping',
      L.compliance,
      [
        'Part IX ready',
        'Every coded transaction maps to its IRS Form 990 line.',
        'Open finances',
        'tab:financials',
      ],
      { authority: 'auto', defaultRelayTarget: 'board' },
    ),
    card(
      'charity-audit-hash-chain',
      'Immutable governance audit trail',
      '2x1',
      'Append-only record of every human sign-off and outbound send',
      L.auditLog,
      [
        'Audit log active',
        'Protected by RLS against mutation or deletion.',
        'Open compliance',
        'tab:verification',
      ],
      { authority: 'auto', defaultRelayTarget: 'board' },
    ),
  ]),
  room('team', 'Team', 'Users', 'more', 11, [
    people,
    charityCustom2x1,
    card(
      'charity-approver-matrix',
      'Named approver routing rules',
      '2x1',
      'Who signs off on bills, grants, donor emails, and filings',
      L.approvals,
      [
        'Default ED routing',
        'Assign domain approvers for finance, grants, and comms.',
        'Manage team',
        'settings:team-permissions',
      ],
      { authority: 'human_only', defaultRelayTarget: 'board' },
    ),
    card(
      'charity-imessage-seats',
      'Verified iMessage and mobile seats',
      '2x1',
      'Staff phones authorized to approve bills and query Phil by text',
      L.members,
      [
        'No phones paired',
        'Pair verified staff numbers for between-visit iMessage sign-off.',
        'Manage team',
        'settings:team-permissions',
      ],
      { authority: 'approve', defaultRelayTarget: 'nonprofit' },
    ),
  ]),
];

export const BOARD_FIDUCIARY_LOG_ROOM = room(
  'fiduciary-log',
  'Fiduciary Log',
  'Route',
  'more',
  10,
  [
    card(
      'inspect-audit-log',
      'Immutable audit log inspection',
      '4x1',
      'Append-only history protected against UPDATE and DELETE',
      L.auditLog,
      [
        'Audit log ready',
        'Every financial approval and grant modification writes an immutable row here.',
        'Open log',
        'tab:fiduciary-log',
      ],
      {
        actionId: 'board.compliance.inspect_audit_log',
        authority: 'auto',
        documentTitle: 'Append-Only Governance and Financial Audit Ledger.pdf',
        documentClause: 'RLS enforces INSERT and SELECT only; zero mutation privileges.',
        defaultRelayTarget: 'foundation',
        stencil: { kind: 'feed' },
      },
    ),
    card(
      'board-conflict-disclosures',
      'Annual conflict-of-interest attestations',
      '2x1',
      'Form 990 Part VI officer and director disclosure status',
      L.compliance,
      [
        'All disclosures current',
        'Annual COI, whistleblower, and document-retention sign-offs.',
        'Open log',
        'tab:fiduciary-log',
      ],
      { authority: 'human_only', defaultRelayTarget: 'board', stencil: { kind: 'checklist' } },
    ),
    card(
      'board-signatory-matrix',
      'Dual-control bank signatory matrix',
      '2x1',
      'Authorized check/wire signers and dollar approval thresholds',
      L.approvals,
      [
        'Signatories current',
        'Tracks dual-signature thresholds across operating accounts.',
        'Open cash',
        'tab:fiduciary',
      ],
      { authority: 'human_only', defaultRelayTarget: 'nonprofit', stencil: { kind: 'roster' } },
    ),
  ],
);
