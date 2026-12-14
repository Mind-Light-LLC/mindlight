/**
 * Phil case_desk DB port interface (Edge / Deno runtime).
 *
 * The raw rows the case desk folds into "who needs me" and "what is waiting in
 * verification". The port only reads; `caseDesk.io.ts` decides what needs attention.
 * Tables come from `20261118074855_case_management_core.sql` (four-room product) and
 * the case spine (`people`, `program_enrollments`, `nonprofit_programs`).
 */

export type CaseDeskView = 'triage' | 'verification';

export interface CaseDeskEnrollmentRow {
  id: string;
  personId: string;
  programId: string | null;
  ownerProfileId: string | null;
}

export interface CaseDeskPersonRow {
  id: string;
  displayName: string;
  firstName: string | null;
  lastName: string | null;
  restricted: boolean;
}

export interface CaseDeskProgramRow {
  id: string;
  name: string;
  confidential: boolean;
}

export interface CaseDeskHouseholdRow {
  id: string;
  displayName: string;
  restricted: boolean;
}

export interface CaseDeskMemberRow {
  personId: string;
  householdId: string;
}

export interface CaseDeskMessageRow {
  personId: string;
  direction: 'inbound' | 'outbound';
  occurredAt: string;
}

export interface CaseDeskChecklistRow {
  personId: string;
  enrollmentId: string;
  label: string;
  dueOn: string;
}

export interface CaseDeskReceiptRow {
  householdId: string;
  status: 'pending' | 'approved';
  createdAt: string;
  expiresAt: string | null;
}

export interface CaseDeskPaymentRow {
  householdId: string;
  payeeName: string;
  amountCents: number;
  createdAt: string;
}

/** Everything one desk read returns. `available: false` means the case tables are absent. */
export interface CaseDeskRaw {
  available: boolean;
  /** True when the rows were read through the caller's RLS-scoped client. */
  userScoped: boolean;
  /** 'mine' when the caller owns enrollments, else 'org'. */
  scope: 'mine' | 'org';
  enrollments: CaseDeskEnrollmentRow[];
  people: CaseDeskPersonRow[];
  programs: CaseDeskProgramRow[];
  households: CaseDeskHouseholdRow[];
  members: CaseDeskMemberRow[];
  messages: CaseDeskMessageRow[];
  checklist: CaseDeskChecklistRow[];
  receipts: CaseDeskReceiptRow[];
  payments: CaseDeskPaymentRow[];
}

export interface CaseDeskPort {
  loadCaseDesk(args: {
    nonprofitId: string;
    userId: string;
    view: CaseDeskView;
    /** ISO date (YYYY-MM-DD) the desk is read for. */
    today: string;
  }): Promise<CaseDeskRaw>;
}

export class CaseDeskPortError extends Error {
  constructor(message = 'case_desk read failed') {
    super(message);
    this.name = 'CaseDeskPortError';
  }
}

/** An empty read: the shape returned when the case tables do not exist yet. */
export function unavailableCaseDesk(userScoped: boolean): CaseDeskRaw {
  return {
    available: false,
    userScoped,
    scope: 'org',
    enrollments: [],
    people: [],
    programs: [],
    households: [],
    members: [],
    messages: [],
    checklist: [],
    receipts: [],
    payments: [],
  };
}
