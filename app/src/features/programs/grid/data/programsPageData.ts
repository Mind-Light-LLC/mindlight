/**
 * What every card on the Programs card page reads, and the pure folds that build it from
 * today's hooks. Types and folds only, so face models and their tests never load React or
 * the network. `ProgramsPageDataProvider.tsx` fills it; `programsPageFixture.ts` fakes it.
 */
import type { FieldProposal } from '@api';
import type { ProgramDraftPayload } from '../../blueprint/programDraftContract';
import type { UseBeneficiariesReturn } from '../../hooks/useBeneficiaries';
import type { PeopleServed } from '../../hooks/usePeopleServed';
import type { CampaignRecord, ProgramRecord } from '../../programs-view/types';
import type { ProgramFinancialsMap } from '../../programs-view/useProgramFinancials';
import type { useProgramsData } from '../../programs-view/useProgramsData';
import type { RosterMember } from '../../utils/programStaff';

/** Where one read stands. A card draws loading, could not load (with retry), or its data. */
export type ProgramsReadState = 'loading' | 'failed' | 'ready';

export interface ProgramsRead {
  state: ProgramsReadState;
  /** The read's own message, when it failed. */
  error: string | null;
}

export interface ProgramsPageReads {
  /** Programs and campaigns, read together. Every card waits on it. */
  programs: ProgramsRead;
  /** Field reports waiting for review. */
  fieldReports: ProgramsRead;
  /** Money per program. It fails only with programs: a figure it could not read is null. */
  financials: ProgramsRead;
}

/** A program as the cards read it: today's record, with the staffing fields it also carries. */
export interface ProgramsPageProgram extends ProgramRecord {
  /** The named point of contact, a `nonprofit_team` row id. */
  lead_team_member_id?: string | null;
  /** Assigned `nonprofit_team` ids. Read them through `resolveProgramStaffing`. */
  assigned_staff?: unknown;
}

/**
 * People with an active enrollment right now: the People enrolled number (decided
 * 2026-11-09). The server does not count it yet; another cell adds it.
 */
export interface ActiveEnrollmentCount {
  /** Distinct people active in at least one program. */
  total: number;
  /** Active people per program id. A program left out has nobody active. */
  byProgram: Readonly<Record<string, number>>;
}

/**
 * What field workers texted in, staged as proposed outcomes for a reviewer. Not sign-ups:
 * see the README, "Field reports are not sign-ups".
 */
export interface ProgramsFieldReports {
  proposals: FieldProposal[];
  count: number;
  /** Reports that came in with a photo. */
  photographedCount: number;
}

type ProgramsData = ReturnType<typeof useProgramsData>;

/** The page's doors into its program sheet, which today's directory body opens. */
export interface ProgramsTabDoors {
  onCreate: (draft?: ProgramDraftPayload) => void;
  onEdit: (program: ProgramRecord) => void;
}

/** What today's tab bodies take beyond the card data. Only pop-ups that reuse them read it. */
export interface ProgramsTabBodies {
  /** Today's beneficiaries hook, for the Enrolled, Import and People bodies. */
  bene: UseBeneficiariesReturn;
  /** Today's program writes, as the Programs tab hands them to its bodies and sheet. */
  onSave: ProgramsData['handleSave'];
  onDelete: ProgramsData['handleDelete'];
  onArchive: ProgramsData['handleArchive'];
  /** Absent on a page with no program sheet, where a pop-up offers no create or edit. */
  doors?: ProgramsTabDoors;
}

export interface ProgramsPageData {
  nonprofitId: string;
  /** Every program the organization may see, internal records already dropped. */
  programs: ProgramsPageProgram[];
  campaigns: CampaignRecord[];
  /**
   * The team, for names. It arrives empty and fills in, and today's read drops its own
   * failure, so an empty list never means nobody is on the team.
   */
  roster: RosterMember[];
  /** Programs a geocoded location puts on the giving map. Empty claims nothing, as above. */
  mappedProgramIds: Set<string>;
  /**
   * People served in the trailing 30 days (`people_served_count`), which is not the People
   * enrolled number. Null while it loads and when it fails: today's hook cannot tell which.
   */
  peopleServed: PeopleServed | null;
  /** The People enrolled number. Null until the server counts it. */
  activeEnrollment: ActiveEnrollmentCount | null;
  fieldReports: ProgramsFieldReports;
  /** By program id: money in through campaigns, spend, budget, grant coverage and health. */
  financials: ProgramFinancialsMap;
  reads: ProgramsPageReads;
  /** Null in a fixture or a preview, where there is nothing live to open. Cards never read it. */
  bodies: ProgramsTabBodies | null;
  /** Reads programs and campaigns again, which reruns the money read too. */
  retry: () => void;
}

const READY: ProgramsRead = { state: 'ready', error: null };
const LOADING: ProgramsRead = { state: 'loading', error: null };

/** One read's state from a hook's own loading flag and message. A message wins. */
export function readOf(loading: boolean, error: string | null): ProgramsRead {
  if (error) return { state: 'failed', error };
  return loading ? LOADING : READY;
}

function isProgramRow(row: unknown): row is ProgramsPageProgram {
  if (typeof row !== 'object' || row === null) return false;
  const { id, name } = row as { id?: unknown; name?: unknown };
  return typeof id === 'string' && id !== '' && typeof name === 'string';
}

/** Today's program rows, typed. A row with no id or no name is not a program a card can name. */
export function cardPrograms(rows: unknown): ProgramsPageProgram[] {
  return Array.isArray(rows) ? rows.filter(isProgramRow) : [];
}

export function fieldReportsOf(proposals: FieldProposal[]): ProgramsFieldReports {
  return {
    proposals,
    count: proposals.length,
    photographedCount: proposals.filter((proposal) => Boolean(proposal.evidence?.mediaUrl)).length,
  };
}

/**
 * The money read's state. It waits on programs and fails with them, and it is ready only
 * once every program it was handed has its row, so no face reads a half-built map.
 */
export function financialsRead(
  programs: ProgramsRead,
  fed: readonly ProgramsPageProgram[],
  financials: ProgramFinancialsMap,
  loading: boolean,
): ProgramsRead {
  if (programs.state !== 'ready') return programs;
  const complete = fed.every((program) => Boolean(financials[program.id]));
  return loading || !complete ? LOADING : READY;
}
