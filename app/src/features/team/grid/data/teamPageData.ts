/**
 * What every card on the Team card page reads, and the pure folds that build it from what
 * the Team tabs read today. Types and folds only, so face models and their tests never load
 * React or the network. `TeamPageDataProvider.tsx` fills it; `teamPageFixture.ts` fakes it.
 */
import type {
  BoardItems,
  CapabilityRoutingState,
  FieldProposal,
  OrgAssertionRow,
  OutboundMessageRow,
  TeamInvitation,
} from '@api';
import type { TeamRosterRow } from '../../internal/components/routing/routingModel';

/** Where one read stands. A card draws loading, could not load (with retry), or its data. */
export interface TeamRead {
  state: 'loading' | 'failed' | 'ready';
  /** The read's own message, when it failed. */
  error: string | null;
}

export interface TeamPageReads {
  /** Teammate tasks and Phil's staged work, as the Board tab reads them. */
  board: TeamRead;
  /** Seats, who holds them and the routes, as the Routing tab reads them. */
  routing: TeamRead;
  /** The organization's record. Ready with no facts when its gate is off: nothing is read. */
  orgRecord: TeamRead;
  /** Pending field report proposals. Ready with none when its gate is off: nothing is read. */
  fieldReports: TeamRead;
}

export interface TeamPageData {
  nonprofitId: string;
  /** The signed-in person, as the Board and Routing tabs take it. Null when nobody is. */
  userId: string | null;
  /**
   * Every `nonprofit_team` row the workspace already holds. The workspace read has no state
   * of its own and drops its failure, so an empty list never means nobody is on the team.
   */
  team: TeamRosterRow[];
  /** Staff invitations the workspace already holds, in every status. */
  invitations: TeamInvitation[];
  /** Null until the board read is ready. */
  board: BoardItems | null;
  /**
   * Messages staged or drafted to send, which the Board shows in Waiting for approval.
   * Zero when outbound approval is off. Null when it is on and its read failed: unknown.
   */
  pendingOutbound: number | null;
  /** Null until the routing read is ready. */
  routing: CapabilityRoutingState | null;
  /**
   * `useWorkspace().orgRecordModelV2Enabled === true`, the gate Settings keeps its
   * organizational record sections behind. Off, no fact is read and Leadership stays hidden.
   */
  orgRecordVisible: boolean;
  /** Every fact on the organization's record. Null until read, and whenever the gate is off. */
  orgFacts: OrgAssertionRow[] | null;
  /** `isFieldReportReviewEnabled()`. Off, no pending field report is read. */
  fieldReportsEnabled: boolean;
  /** Pending field report proposals. Null until read, and whenever the gate is off. */
  fieldReports: FieldProposal[] | null;
  reads: TeamPageReads;
  /** Reads the board, routing, record, and field reports again. */
  retry: () => void;
}

const READY: TeamRead = { state: 'ready', error: null };
const LOADING: TeamRead = { state: 'loading', error: null };

/** One read's state from its own loading flag and message. A message wins. */
export function readOf(loading: boolean, error: string | null): TeamRead {
  if (error) return { state: 'failed', error };
  return loading ? LOADING : READY;
}

const VOLUNTEER_ROLES: ReadonlySet<string> = new Set(['volunteer', 'intern']);
const isStaffRole = (member: TeamRosterRow): boolean => !VOLUNTEER_ROLES.has(member.role ?? '');

export interface TeamStaff {
  /** Teammates with an active membership. */
  active: TeamRosterRow[];
  /** People the organization lists who have no account yet: pending, with no profile. */
  listed: TeamRosterRow[];
}

/**
 * The Staff tab's roster, split the way `useDirectoryTab` splits it: active teammates, then
 * listed people with no account. Volunteers and interns belong to the Volunteers group.
 */
export function staffOf(team: readonly TeamRosterRow[]): TeamStaff {
  const staff = team.filter(isStaffRole);
  return {
    active: staff.filter((member) => member.status === 'active'),
    listed: staff.filter((member) => member.status === 'pending' && !member.profile_id),
  };
}

/** Invitations still waiting for an answer, as the Staff tab counts them. */
export function pendingInvitesOf(invitations: readonly TeamInvitation[]): TeamInvitation[] {
  return invitations.filter(
    (invite) => String(invite.status || 'pending').toLowerCase() === 'pending',
  );
}

const PENDING_OUTBOUND: ReadonlySet<string> = new Set(['staged', 'drafted']);

/** How many messages wait to be sent: the Board's own staged and drafted rows. */
export function pendingOutboundCount(rows: readonly Pick<OutboundMessageRow, 'status'>[]): number {
  return rows.filter((row) => PENDING_OUTBOUND.has(row.status)).length;
}
