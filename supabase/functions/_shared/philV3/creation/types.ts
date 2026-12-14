/**
 * Creation Studio shared contract types.
 *
 * PURE TS ONLY. No React, no @api, no browser globals (no window / document /
 * crypto / Intl). This module is mirrored verbatim into the Edge `_shared`
 * layer by the Phil staged-creation companion spec, so it must stay a clean
 * copy. Anything that needs the DOM or Intl belongs in the `.tsx` controls or
 * the hooks, never here.
 */

/** The closed five-driver provenance vocabulary. */
export type ProvenanceDriver =
  'new_funding' | 'community_need' | 'board_direction' | 'seasonal' | 'grant_requirement';

/**
 * Runtime tuple of the driver union, in display order. Kept next to the type so
 * a shape-pinning test (this side and the Edge mirror) fails if the set drifts.
 */
export const PROVENANCE_DRIVERS: readonly ProvenanceDriver[] = [
  'new_funding',
  'community_need',
  'board_direction',
  'seasonal',
  'grant_requirement',
];

/** Human labels for each driver. Plain strings, so this stays pure. */
export const PROVENANCE_DRIVER_LABELS: Record<ProvenanceDriver, string> = {
  new_funding: 'New funding',
  community_need: 'Community need',
  board_direction: 'Board direction',
  seasonal: 'Seasonal',
  grant_requirement: 'Grant requirement',
};

/** Provenance recorded on a created record. */
export interface CreationContext {
  drivers: ProvenanceDriver[];
  blueprintId: string | null;
  source: 'blueprint_sheet' | 'phil_staged';
}

/** A single validation failure, tied to the field that produced it. */
export type DraftValidationIssue = { field: string; message: string };

/** The result of validating a candidate against a draft contract. */
export type DraftValidationResult<TDraft> =
  { ok: true; draft: TDraft } | { ok: false; issues: DraftValidationIssue[] };

/** One validated, pure draft-payload contract per record type. */
export interface DraftContract<TDraft> {
  recordType: 'program' | 'campaign' | 'grant' | 'volunteer_opportunity';
  empty(): TDraft;
  validate(candidate: unknown): DraftValidationResult<TDraft>;
}

/** Org-scaled snap points for a currency slider. */
export interface FinancialScale {
  snapPoints: number[];
  max: number;
  /**
   * false = a fixed default scale because the workspace has no financial data
   * yet; the UI labels it honestly instead of presenting it as an insight.
   */
  derived: boolean;
}

/** A single real workspace fact shown in the Why now strip. */
export interface WhyNowFact {
  id: string;
  label: string;
  value: string;
}

/** A curated starting point offered by the Why now strip. */
export interface WhyNowSuggestion {
  id: string;
  label: string;
  description?: string;
}
