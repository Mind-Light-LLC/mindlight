/**
 * Canonical Phil citation schema shared across the web application and Deno Edge.
 *
 * Defines source provenance classes, file chunk locators, and the discriminated
 * row-addressable citation union attached to factual claims. Zero external
 * dependencies. No any.
 */

export type PhilSourceClass =
  'official' | 'verified_internal' | 'grant_history' | 'structured_public' | 'grounded_fallback';

/**
 * Where an uploaded-file chunk sits: workspace file id, page or spreadsheet
 * cell/sheet, and extraction revision. Every field is optional and additive.
 */
export interface PhilChunkLocator {
  fileId?: string;
  page?: number;
  cell?: string;
  sheet?: string;
  revision?: string;
}

/** Closed set of row-addressable source kinds a citation may reference. */
export type PhilCitationKind =
  | 'ledger'
  | 'program'
  | 'outcome'
  | 'opportunity'
  | 'chunk'
  | 'foundation'
  | 'user'
  | 'financial'
  | 'donation'
  | 'event'
  | 'campaign'
  | 'team'
  | 'nonprofit'
  | 'web'
  | 'sector'
  | 'transaction'
  | 'grant_allocation'
  | 'grant'
  | 'past_answer'
  | 'grant_application'
  | 'fund'
  | 'budget'
  | 'aggregate'
  | 'assertion';

/** Ledger sub-tables a ledger citation may address. */
export type PhilLedgerTable =
  'nonprofit_mission' | 'nonprofit_pillars' | 'nonprofit_aspirations' | 'nonprofit_voice_profile';

/** Discriminated row-addressable citation union resolved during turn validation. */
export type PhilCitation =
  | {
      kind: 'ledger';
      table: PhilLedgerTable;
      rowId: string;
      revisionId?: string;
      sourceClass?: PhilSourceClass;
    }
  | { kind: 'program'; programId: string; sourceClass?: PhilSourceClass }
  | { kind: 'outcome'; outcomeId: string; sourceClass?: PhilSourceClass }
  | {
      kind: 'opportunity';
      opportunityId: string;
      field?: string;
      sourceClass?: PhilSourceClass;
    }
  | {
      kind: 'chunk';
      chunkId: string;
      score: number;
      sourceClass?: PhilSourceClass;
      locator?: PhilChunkLocator;
    }
  | {
      kind: 'foundation';
      foundationId: string;
      field?: string;
      sourceClass?: PhilSourceClass;
    }
  | { kind: 'user'; sessionId: string; messageId: string }
  | { kind: 'financial'; transactionId: string; field?: string; sourceClass?: PhilSourceClass }
  | { kind: 'donation'; donationId: string; field?: string; sourceClass?: PhilSourceClass }
  | { kind: 'event'; eventId: string; field?: string; sourceClass?: PhilSourceClass }
  | { kind: 'campaign'; campaignId: string; field?: string; sourceClass?: PhilSourceClass }
  | { kind: 'team'; memberId: string; field?: string; sourceClass?: PhilSourceClass }
  | { kind: 'nonprofit'; nonprofitId: string; field?: string; sourceClass?: PhilSourceClass }
  | { kind: 'web'; sourceId: string; url: string; title?: string }
  | {
      kind: 'sector';
      chunkId: string;
      score: number;
      documentRef?: string;
      sourceClass?: PhilSourceClass;
    }
  | {
      kind: 'transaction';
      transactionId: string;
      period?: string;
      field?: string;
      sourceClass?: PhilSourceClass;
    }
  | {
      kind: 'grant_allocation';
      allocationId: string;
      field?: string;
      sourceClass?: PhilSourceClass;
    }
  | { kind: 'grant'; grantId: string; field?: string; sourceClass?: PhilSourceClass }
  | {
      kind: 'past_answer';
      entryId: string;
      score: number;
      funder?: string;
      awardedYear?: number;
      sourceClass?: PhilSourceClass;
    }
  | {
      kind: 'grant_application';
      applicationId: string;
      field?: string;
      sourceClass?: PhilSourceClass;
    }
  | { kind: 'fund'; fundId: string; field?: string; sourceClass?: PhilSourceClass }
  | { kind: 'budget'; budgetId: string; field?: string; sourceClass?: PhilSourceClass }
  | { kind: 'aggregate'; read: string; sourceClass?: PhilSourceClass }
  | { kind: 'assertion'; assertionId: string; sourceClass?: PhilSourceClass };

/** @deprecated Temporary bridge alias for Wave 4 edge _shared/philV3 migration. */
export type PhilV3CitationKind = PhilCitationKind;
/** @deprecated Temporary bridge alias for Wave 4 edge _shared/philV3 migration. */
export type PhilV3LedgerTable = PhilLedgerTable;
/** @deprecated Temporary bridge alias for Wave 4 edge _shared/philV3 migration. */
export type PhilV3Citation = PhilCitation;
