/**
 * Day-one Org Record. Coverage states match
 * `supabase/functions/_shared/world-model/domain/dayOneCoverage.ts`
 * (loaded | empty | gap). The client cannot import that Deno module; this
 * feature applies the same machine to workspace reads. A colocated test
 * reads the Edge file off disk so the five-object order cannot drift.
 */

export const DAY_ONE_OBJECTS = ['identity', 'programs', 'money', 'grants', 'knowledge'] as const;

export type OrgRecordObjectId = (typeof DAY_ONE_OBJECTS)[number];

/** Same three states as Edge `DayOneState`. */
export type DayOneState = 'loaded' | 'empty' | 'gap';

/**
 * Where the fact came from. `gap` means we do not have it. `inferred` is public
 * filings (990 / register extract), never silently treated as provided.
 * `empty` is a confirmed miss after a query.
 */
export type OrgRecordSourceKind = 'provided' | 'inferred' | 'connected' | 'empty' | 'gap';

/** Where a gap CTA takes the viewer. `files` and `memory` are Home overlays. */
export type OrgRecordCtaTarget = 'programs' | 'financials' | 'grants' | 'files' | 'memory';

export interface OrgRecordIdentityInput {
  name?: string | null;
  mission?: string | null;
  ein?: string | null;
  nteeCode?: string | null;
  irsSubsection?: string | null;
  countryCode?: string | null;
  taxForm990Url?: string | null;
  compliance990Url?: string | null;
  programExpensePercent?: number | null;
}

export interface OrgRecordDeriveInput {
  identity: OrgRecordIdentityInput;
  programCount: number;
  grantCount: number;
  /** True only when an accounting connector reports connected. Never inferred from $0. */
  moneyConnected: boolean;
  /** workspace_file + program_artifact counts. Chat uploads do not count. */
  ownedFileCount: number;
  /**
   * Trail (or perceive) already queried programs and grants. After Home's
   * trail load this is true, so a zero count is empty rather than unloaded gap.
   */
  queried: boolean;
}

export interface OrgRecordObject {
  id: OrgRecordObjectId;
  state: DayOneState;
  sourceKind: OrgRecordSourceKind;
  /** Present only on gaps. Empty and loaded have no CTA. */
  ctaTarget: OrgRecordCtaTarget | null;
}

export interface OrgRecordProgramItem {
  id: string;
  title: string;
  description: string;
}

export interface OrgRecordGrantMatchItem {
  id: string;
  funderName: string;
  grantTitle: string;
  amount: string;
  dueDate: string;
  fitProgram: string;
}

export interface OrgRecordFinancialsSnapshot {
  taxYear: number;
  filingDateLabel: string;
  revenueLabel: string;
  revenueDeltaLabel: string;
  expensesLabel: string;
  netSurplusLabel: string;
  programPct: number;
  managementPct: number;
  fundraisingPct: number;
  programServiceExpenses?: number | null;
  managementGeneralExpenses?: number | null;
  fundraisingExpenses?: number | null;
  totalExpenses?: number | null;
}

export interface OrgRecordBundle {
  orgName?: string | null;
  ein?: string | null;
  city?: string | null;
  state?: string | null;
  officerName?: string | null;
  officerTitle?: string | null;
  websiteDomain?: string | null;
  programs?: OrgRecordProgramItem[];
  financials?: Partial<OrgRecordFinancialsSnapshot>;
  grants?: OrgRecordGrantMatchItem[];
}
