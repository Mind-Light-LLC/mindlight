/**
 * Web runtime re-export shim for the canonical Phil emit envelope contract in
 * packages/contracts/src/philEnvelope.ts, retaining the verbatim citation mirror
 * region compared against supabase/functions/_shared/philV3/citation.ts.
 */
export {
  PHIL_V3_ENVELOPE_VERSION,
  isPhilV3Envelope,
  type PhilV3Artifacts,
  type PhilV3BackgroundTaskBlock,
  type PhilV3BackgroundTaskChannel,
  type PhilV3Block,
  type PhilV3BlockAccent,
  type PhilV3BlockKind,
  type PhilV3CalloutBlock,
  type PhilV3Card,
  type PhilV3CardBlock,
  type PhilV3CardField,
  type PhilV3ClarifyOption,
  type PhilV3ClarifyQuestion,
  type PhilV3DocumentBlock,
  type PhilV3Envelope,
  type PhilV3EvidenceVerdict,
  type PhilV3Handback,
  type PhilV3Message,
  type PhilV3Meta,
  type PhilV3MetricBlock,
  type PhilV3MonetaryFidelity,
  type PhilV3ProseBlock,
  type PhilV3RecordConsulted,
  type PhilV3SetupStepBlock,
  type PhilV3SkillRef,
  type PhilV3Status,
  type PhilV3SubAgent,
  type PhilV3SurfaceBlock,
  type PhilV3TableBlock,
  type PhilV3ToolInventoryBlock,
  type PhilV3ToolInventoryOption,
  type PhilV3ValueFidelityVerdict,
  type PhilV3VerifyStats,
  type PhilV3WorkspaceAction,
  type PhilV3WorkspaceActionKind,
  type PhilV3ActivityBlock,
  type PhilV3ActivityChange,
  type PhilV3ActivityItem,
  type PhilV3ActivityPerson,
  type PhilV3ActivityRecordRef,
  type PhilV3ActivitySpan,
  type PhilV3CalloutPerson,
  type PhilV3CalloutTone,
  type PhilV3CreationDraft,
  type PhilV3CreationDraftField,
  type PhilV3CreationDraftFieldState,
} from '../../packages/contracts/src/philEnvelope.ts';

export type PhilSourceClass =
  'official' | 'verified_internal' | 'grant_history' | 'structured_public' | 'grounded_fallback';

// PHILV3-MIRROR-START(citation)
/**
 * Where a chunk's evidence sits, as data (MF4, T341). Populated for uploaded
 * files from the chunk metadata the indexer writes: the workspace file, the
 * page or sheet cell of the quote (typed-fact chunks), and the source revision
 * the text was extracted from. Every field optional; a chunk from another
 * source carries none. Additive: readers that ignore it are unchanged.
 */
export interface PhilChunkLocator {
  fileId?: string;
  page?: number;
  cell?: string;
  sheet?: string;
  revision?: string;
}

/**
 * The kind of source a citation references. Verbatim from PHIL_V3_SPEC section
 * 12. Each variant names the table / corpus the row lives in:
 *   - `ledger`      : a Mission Ledger row (mission / pillars / aspirations / voice).
 *   - `program`     : a `nonprofit_programs` row.
 *   - `outcome`     : a `nonprofit_program_outcomes` row.
 *   - `opportunity` : a `grant_opportunities` row (optionally a specific field).
 *   - `chunk`       : a `phil_knowledge_chunks` RAG hit (carries a match score).
 *   - `foundation`  : a `foundation_profiles` (990-PF) row.
 *   - `user`        : an explicit user statement in the session transcript.
 *   - `financial`   : a `financial_transactions` row (a runway/burn metric or a transaction row).
 *   - `donation`    : a `donations` row (a recent-donation row / at-risk-donor card).
 *   - `event`       : an `events` row (an upcoming-events row / next-event card).
 *   - `campaign`    : a `campaigns` row (an active-campaigns row / top-campaign card).
 *   - `team`        : a `staff` row (a team-member row / coverage callout).
 *   - `nonprofit`   : a public `nonprofits` profile row (search result / match / PUBLIC verification score).
 *   - `sector`      : a `phil_sector_knowledge_chunks` RAG hit (the GLOBAL curated sector corpus; carries a match score).
 *   - `transaction`      : a `financial_transactions` row (a finance-snapshot / functional-expense figure rolls it up; the aggregate cites its representative rows and an optional grouped period).
 *   - `grant_allocation` : a `grant_allocations` row (the row a restricted grant-spend figure traces to; cite-or-strip anchors every dollar to one of these).
 *   - `grant`            : a `nonprofit_grants` row (a grant on the books, awarded or tracked; `list_awarded_grants` and
 *                      `list_open_grants` mint these, so an award figure traces to its own row instead of a coarse line).
 *   - `past_answer`  : a `nonprofit_knowledge_base` row with `source_type='grant_answer'` (an answer this
 *                      organisation itself gave on an earlier application, captured by `grant-kb-capture`;
 *                      carries a match score). Deliberately NOT reusing `chunk`, which addresses a
 *                      `phil_knowledge_chunks` row: a citation must address the table it came from.
 *   - `grant_application` : a `nonprofit_grant_applications` row (a pipeline application; `list_grant_applications` mints these).
 *   - `fund`             : a `nonprofit_funds` row (a fund on the books with its balance and restriction; `list_funds`).
 *   - `budget`           : a `budgets` row (an operating budget with its total and line items; `list_budgets`).
 *   - `aggregate`        : a figure a read tool COMPUTED server-side this turn (a giving total, an open-application
 *                      count, a program total), addressed by the read's name. Its snippet is the read's own figures,
 *                      and every figure a sentence citing it states must appear there (claimGrounding.ts).
 *   - `assertion`    : a current org-record fact on the world-model snapshot (field fact, org-scoped
 *                      memory entry, or Mission Ledger projection). Chat residue is not this kind.
 */
export type PhilV3CitationKind =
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

/** Ledger sub-tables a `ledger` citation may point at. */
export type PhilV3LedgerTable =
  'nonprofit_mission' | 'nonprofit_pillars' | 'nonprofit_aspirations' | 'nonprofit_voice_profile';

/**
 * A single citation. Discriminated on `kind`. This is the v3 evolution of the
 * substrate's `PhilEvidenceCitation`: it keeps the optional `sourceClass`
 * provenance hint (so the citation pill can colour itself) but adds the typed,
 * row-addressable reference the validator resolves against.
 */
// prettier-ignore
export type PhilV3Citation =
  | {
      kind: 'ledger';
      table: PhilV3LedgerTable;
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
      /** Optional file/page/revision of the evidence (see PhilChunkLocator). */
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
  | { kind: 'sector'; chunkId: string; score: number; documentRef?: string; sourceClass?: PhilSourceClass }
  | { kind: 'transaction'; transactionId: string; period?: string; field?: string; sourceClass?: PhilSourceClass }
  | { kind: 'grant_allocation'; allocationId: string; field?: string; sourceClass?: PhilSourceClass }
  | { kind: 'grant'; grantId: string; field?: string; sourceClass?: PhilSourceClass }
  | { kind: 'past_answer'; entryId: string; score: number; funder?: string; awardedYear?: number; sourceClass?: PhilSourceClass }
  | { kind: 'grant_application'; applicationId: string; field?: string; sourceClass?: PhilSourceClass }
  | { kind: 'fund'; fundId: string; field?: string; sourceClass?: PhilSourceClass }
  | { kind: 'budget'; budgetId: string; field?: string; sourceClass?: PhilSourceClass }
  | { kind: 'aggregate'; read: string; sourceClass?: PhilSourceClass }
  | { kind: 'assertion'; assertionId: string; sourceClass?: PhilSourceClass };
// PHILV3-MIRROR-END(citation)

// PHILV3-MIRROR-START(envelope)
// Canonical source: packages/contracts/src/philEnvelope.ts and philEnvelopeBlocks.ts
// export interface PhilV3CardField {
// export interface PhilV3Card {
// cards: PhilV3Card[];
// blocks?: PhilV3Block[];
// export type PhilV3BlockKind =
//   | 'document'
//   | 'entity_chip';
// export interface PhilV3ProseBlock {
// export interface PhilV3MetricBlock {
// export interface PhilV3TableBlock {
// export interface PhilV3CalloutBlock {
// export interface PhilV3CardBlock {
// export type PhilV3Block =
// export type PhilV3WorkspaceActionKind =
//   | 'open_file_upload'
//   | 'open_integration_connect'
//   | 'navigate_mode'
//   | 'open_creation_flow'
//   | 'open_team_invite'
//   | 'stage_standing_task'
//   | 'trigger_export'
//   | 'seed_followup';
// export interface PhilV3WorkspaceAction {
// workspaceActions?: readonly PhilV3WorkspaceAction[];
// export type PhilV3CalloutTone = 'tip' | 'warning' | 'info' | 'block';
// export interface PhilV3CalloutPerson {
//   | 'activity';
// export interface PhilV3ActivityItem {
// export interface PhilV3ActivityBlock {
// recommended?: number;
// why?: string;
// fieldKey?: string;
// export interface PhilV3CreationDraft {
// creationDraft?: PhilV3CreationDraft;
// PHILV3-MIRROR-END(envelope)
