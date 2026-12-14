import type { AudienceRoleKey } from './positionPersonasData';

export interface RoomAgentWorker {
  readonly agentName: string;
  readonly steps: readonly string[];
  readonly siblingRoomLabel: string;
  readonly siblingRoomIdx: number;
  readonly siblingAction: string;
}

const w = (
  agentName: string,
  steps: readonly string[],
  siblingRoomLabel: string,
  siblingRoomIdx: number,
  siblingAction: string,
): RoomAgentWorker => ({ agentName, steps, siblingRoomLabel, siblingRoomIdx, siblingAction });

const DEFAULT_WORKER = w(
  'Phil Ops Agent',
  [
    'Syncing verified bank lines and program counts',
    'Checking grant milestones and compliance rules',
  ],
  'Finances',
  1,
  'Reconciling Plaid Operating #401 against QuickBooks classes',
);

const WORKERS_BY_ROLE_AND_ROOM: Readonly<
  Record<AudienceRoleKey, Readonly<Record<string, RoomAgentWorker>>>
> = {
  staff: {
    home: w(
      'Phil Daily Brief Agent',
      [
        'Tallying 142 pantry check-ins for Alameda MLF-014',
        'Flagging 2 restricted bills for ED sign-off',
      ],
      'Grants',
      2,
      'Drafting Q4 interim narrative with 19 source citations',
    ),
    financials: w(
      'Phil Finance Coding Agent',
      [
        'Matching East Bay Produce #4812 to Alameda MLF-014 Clause §3',
        'Verifying 0 disallowed expenses',
      ],
      'Donors',
      3,
      'Drafting 48-hour IRS 501(c)(3) receipts for recent gifts',
    ),
    grants: w(
      'Phil Grant Writer Agent',
      ['Linking 19 verified ledger and intake citations to Q3 report', 'Checking Jan 12 deadline'],
      'Compliance',
      6,
      'Sweeping CA AB 488 and IRS Pub 78 registry standing',
    ),
    donors: w(
      'Phil Stewardship Agent',
      [
        'Preparing IRS Pub 1771 receipt for Gift #4821 ($5,000)',
        'Matching Acme Cloud 1:1 eligibility',
      ],
      'Programs',
      4,
      'Logging 64 Reading Lab student sessions with zero PII leak',
    ),
    programs: w(
      'Phil Intake & Impact Agent',
      [
        'Counting 142 express Wallet Pass pantry pickups at Bay A',
        'Isolating confidential notes under RLS',
      ],
      'Events',
      5,
      'Syncing 15 Saturday corporate shift holds with Acme Cloud',
    ),
    events: w(
      'Phil Shift Coordinator Agent',
      [
        'Confirming 15 Acme Cloud volunteers for Saturday Bay B',
        'Verifying signed digital waivers',
      ],
      'Finances',
      1,
      'Separating gala ticket FMV from tax-deductible gifts',
    ),
    verification: w(
      'Phil Compliance Watch Agent',
      [
        'Verifying CA AB 488 & RRF-1 good standing with CA AG Registry',
        'Checking FY25 Form 990 Part IX',
      ],
      'Grants',
      2,
      'Attaching compliance proof to Alameda MLF-014 renewal',
    ),
  },
  board: {
    overview: w(
      'Phil Fiduciary Monitor Agent',
      [
        'Verifying 6.4-month unrestricted cash runway against 3-month floor',
        'Staging Q4 packet for David Park',
      ],
      'Committees',
      3,
      'Collecting 9/9 annual COI disclosures ahead of Dec 14 board vote',
    ),
    cash: w(
      'Phil Treasury Posture Agent',
      [
        'Reconciling Mechanics Bank #401 ($142.8K) + Reserve ($75.6K)',
        'Confirming zero commingling',
      ],
      '990 & Audit',
      2,
      'Cross-checking Part IX functional expense split (88.8% program)',
    ),
    audit: w(
      'Phil 990 & Audit Agent',
      [
        'Indexing 1,285 append-only RLS audit events for CPA review',
        'Confirming CA AB 488 currency',
      ],
      'Cash & Runway',
      1,
      'Refreshing Plaid operating balance and 90-day reserve cushion',
    ),
    committees: w(
      'Phil Committee Packet Agent',
      [
        'Assembling Finance Committee Q4 Cash Memo for Thursday review',
        'Verifying quorum (8/9 RSVPs)',
      ],
      '990 & Audit',
      2,
      'Verifying 0 exceptions on Alameda MLF-014 Clause §3',
    ),
  },
  foundations: {
    portfolio: w(
      'Phil Portfolio Oversight Agent',
      [
        'Rolling up Q3 milestones across 12 Bay Area grantee rooms',
        'Verifying Oak Street 95% target',
      ],
      'Compliance',
      3,
      'Running daily IRS Pub 78 & CA AB 488 sweep across 12 grantees',
    ),
    grantees: w(
      'Phil Grantee Sync Agent',
      [
        'Ingesting Christina Alvarez signed Q3 report with 19 citations',
        'Building Thu 10 AM pre-brief',
      ],
      'Drawdowns',
      2,
      'Auditing $106.6K direct meals spend against Clause §3',
    ),
    drawdowns: w(
      'Phil Clause & Drawdown Agent',
      ['Checking $106,600 Alameda MLF-014 spend ($0 disallowed)', 'Confirming 11.2% admin ratio'],
      'Grantees',
      1,
      'Updating live Reading Lab enrollment (64 students verified)',
    ),
    compliance: w(
      'Phil Pub 78 & AB 488 Agent',
      [
        'Verifying EIN 95-4812044 active status on IRS Pub 78',
        'Confirming CA AG Registry standing',
      ],
      'Portfolio',
      0,
      'Tracking $260K committed pool and Jan 12 renewal window',
    ),
  },
  corporate: {
    'csr-home': w(
      'Phil CSR Pacing Agent',
      [
        'Tracking 69% Q4 matching pool utilization ($34.5K / $50K)',
        'Staging $2,500 Oak Street match',
      ],
      'AB 488 Standing',
      3,
      'Sweeping IRS Pub 78 and CA AB 488 for all 6 recipient charities',
    ),
    matching: w(
      'Phil Match Verification Agent',
      ['Validating Marcus Vance $2,500 receipt against AB 488 standing', 'Checking $5,000 cap'],
      'Team Shifts',
      2,
      'Confirming 15/15 digital waivers for Saturday Bay B shift',
    ),
    volunteers: w(
      'Phil Team Shift Agent',
      ['Holding 15 Saturday Oak Street Pantry spots (Bay B)', 'Pushing Apple Wallet QR passes'],
      'Matching Grants',
      1,
      'Preparing Q4 treasury match batch ($2,500 staged)',
    ),
    ab488: w(
      'Phil Recipient Vetting Agent',
      [
        'Verifying 6/6 partner nonprofits on CA AB 488 & IRS Pub 78',
        'Assembling Q4 ESG Impact Proof',
      ],
      'CSR Impact Hub',
      0,
      'Refreshing Oak Street partner impact (142 households/wk)',
    ),
  },
  donors_volunteers: {
    impact: w(
      'Phil Supporter Agent',
      [
        'Linking your $5,000 gift to 142 weekly pantry households',
        'Tracking $5,000 Acme Cloud match',
      ],
      'Volunteer Shifts',
      2,
      'Holding 2 family sorting spots at Bay B and syncing VTO log',
    ),
    giving: w(
      'Phil Tax Receipt Agent',
      ['Compiling consolidated 2026 IRS 501(c)(3) tax summary PDF', 'Verifying EIN 95-4812044'],
      'Matching Gifts',
      3,
      'Confirming Acme Cloud $5,000 match submission status',
    ),
    shifts: w(
      'Phil Volunteer Concierge Agent',
      ['Confirming 2 Saturday 8:30 AM produce sorting spots at Bay B', 'Exporting 38 VTO hours'],
      'Giving & Receipts',
      1,
      'Keeping your 2026 CPA tax summary updated automatically',
    ),
    matching: w(
      'Phil Employer Match Agent',
      ['Pairing Gift #4821 receipt with Oak Street AB 488 standing', 'Tracking $5,000 payout'],
      'My Impact',
      0,
      'Refreshing weekly pantry and Reading Lab outcomes you funded',
    ),
  },
  beneficiaries: {
    benefits: w(
      'Phil Benefits Navigator Agent',
      [
        'Confirming Saturday 9:00 AM produce basket at Bay A',
        'Verifying $280 winter utility credit',
      ],
      'Appointments',
      3,
      'Preparing Wed 2:00 PM private caseworker check-in reminder',
    ),
    pantry: w(
      'Phil Pantry Logistics Agent',
      [
        'Holding Saturday 9:00 AM Bay A slot with dietary preferences',
        'Keeping Wallet Pass #1042-05 ready',
      ],
      'Family Services',
      2,
      'Confirming Mateo & Sofia Reading Lab seats (Tue/Thu 3:30 PM)',
    ),
    family: w(
      'Phil Family Services Agent',
      [
        'Syncing Mateo & Sofia Reading Lab progress (92% on track)',
        'Matching 3 open local benefits',
      ],
      'Food & Pantry',
      1,
      'Keeping Saturday Bay A produce & dairy basket reserved',
    ),
    appointments: w(
      'Phil Care Coordination Agent',
      [
        'Confirming Wed 2:00 PM private Room 1C check-in',
        'Keeping 1-text iMessage reschedule active',
      ],
      'My Benefits',
      0,
      'Tracking $280 utility credit and active Wallet Pass balance',
    ),
  },
};

export function resolveRoomAgentWorker(role: AudienceRoleKey, roomId: string): RoomAgentWorker {
  const byRole = WORKERS_BY_ROLE_AND_ROOM[role];
  if (!byRole) return DEFAULT_WORKER;
  return byRole[roomId] ?? Object.values(byRole)[0] ?? DEFAULT_WORKER;
}
