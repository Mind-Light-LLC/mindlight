/**
 * Phil citation schema (Edge / Deno runtime).
 *
 * Evidence is a FIRST-CLASS field of the Phil envelope and is validated in the
 * `validate` phase of the thin loop, not a decorative type. A `PhilCitation` is
 * the discriminated reference a skill attaches to every factual claim.
 *
 * It sits on TOP of the existing `PhilSourceClass` vocabulary from
 * `../philEvidenceTypes.ts` (imported, not re-declared) so the Phil layer reuses
 * the substrate's source-class taxonomy rather than forking it.
 *
 * DUPLICATION IS INTENTIONAL across runtimes. The type-only shape is mirrored
 * in `src/types/philEnvelope.ts` (Vite runtime). There is NO cross-runtime
 * import (`src/` <-> `supabase/functions/`) per `.claude/rules/edge-functions.md`.
 * The mirrored TYPE declarations live inside the sentinel region below; the
 * runtime guard and the const set live outside it. The envelope mirror test
 * compares the region byte for byte against the client mirror.
 *
 * No `any`.
 */

import type { PhilSourceClass } from '../philEvidenceTypes.ts';

export type { PhilSourceClass };

// WAVE4-COMPAT: remove in W4-C1 (byte-identical mirror for philv3-envelope-mirror.test.ts)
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

/** Canonical Phil citation types (aliased from the Wave 4 mirrored declarations above). */
export type PhilCitationKind = PhilV3CitationKind;
export type PhilLedgerTable = PhilV3LedgerTable;
export type PhilCitation = PhilV3Citation;

/** The closed set of citation kinds, for runtime validation. */
export const PHIL_CITATION_KINDS: readonly PhilCitationKind[] = [
  'ledger',
  'program',
  'outcome',
  'opportunity',
  'chunk',
  'foundation',
  'user',
  'financial',
  'donation',
  'event',
  'campaign',
  'team',
  'nonprofit',
  'web',
  'sector',
  'transaction',
  'grant_allocation',
  'grant',
  'past_answer',
  'assertion',
  'grant_application',
  'fund',
  'budget',
  'aggregate',
] as const;

const LEDGER_TABLES: readonly PhilLedgerTable[] = [
  'nonprofit_mission',
  'nonprofit_pillars',
  'nonprofit_aspirations',
  'nonprofit_voice_profile',
] as const;

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

/**
 * Structural type guard for a `PhilCitation`. Validates only the shape (which
 * fields a given `kind` requires); it does NOT resolve the reference against a
 * live DB row. Live resolution is the validator's injectable `resolveCitation`
 * hook (a later data-layer slice). Never throws.
 */
export function isPhilCitation(value: unknown): value is PhilCitation {
  if (typeof value !== 'object' || value === null) return false;
  const c = value as Record<string, unknown>;
  switch (c.kind) {
    case 'ledger':
      return (
        typeof c.table === 'string' &&
        LEDGER_TABLES.includes(c.table as PhilLedgerTable) &&
        isNonEmptyString(c.rowId)
      );
    case 'program':
      return isNonEmptyString(c.programId);
    case 'outcome':
      return isNonEmptyString(c.outcomeId);
    case 'opportunity':
      return isNonEmptyString(c.opportunityId);
    case 'chunk':
      return isNonEmptyString(c.chunkId) && typeof c.score === 'number' && Number.isFinite(c.score);
    case 'foundation':
      return isNonEmptyString(c.foundationId);
    case 'user':
      return isNonEmptyString(c.sessionId) && isNonEmptyString(c.messageId);
    case 'financial':
      return isNonEmptyString(c.transactionId);
    case 'donation':
      return isNonEmptyString(c.donationId);
    case 'event':
      return isNonEmptyString(c.eventId);
    case 'campaign':
      return isNonEmptyString(c.campaignId);
    case 'team':
      return isNonEmptyString(c.memberId);
    case 'nonprofit':
      return isNonEmptyString(c.nonprofitId);
    case 'web':
      return isNonEmptyString(c.sourceId) && isNonEmptyString(c.url);
    case 'sector':
      return isNonEmptyString(c.chunkId) && typeof c.score === 'number' && Number.isFinite(c.score);
    case 'transaction':
      return isNonEmptyString(c.transactionId);
    case 'grant_allocation':
      return isNonEmptyString(c.allocationId);
    case 'grant':
      return isNonEmptyString(c.grantId);
    case 'past_answer':
      return isNonEmptyString(c.entryId) && typeof c.score === 'number' && Number.isFinite(c.score);
    case 'assertion':
      return isNonEmptyString(c.assertionId);
    case 'grant_application':
      return isNonEmptyString(c.applicationId);
    case 'fund':
      return isNonEmptyString(c.fundId);
    case 'budget':
      return isNonEmptyString(c.budgetId);
    case 'aggregate':
      return isNonEmptyString(c.read);
    default:
      return false;
  }
}

/**
 * The row id of the pipeline, ledger and computed-figure kinds (2026-10-11),
 * '' for every other kind. `citationRefId` (skills/grantDraft.io.ts) falls
 * through to this, so `citationKey` yields `grant_application:<id>`,
 * `fund:<id>`, `budget:<id>` and `aggregate:<read>`, exactly what `markerToKey`
 * derives from the marker the model writes.
 */
export function pipelineRefId(citation: PhilCitation): string {
  switch (citation.kind) {
    case 'grant_application':
      return citation.applicationId;
    case 'fund':
      return citation.fundId;
    case 'budget':
      return citation.budgetId;
    case 'aggregate':
      return citation.read;
    default:
      return '';
  }
}

export interface CitationEntityMeta {
  readonly table: string;
  readonly primaryKey: string;
  readonly amountColumns: readonly string[];
}

export const CITATION_KIND_ALIASES: Readonly<Partial<Record<PhilCitationKind, PhilCitationKind>>> =
  Object.freeze({ financial: 'transaction' });

export function normalizeCitationKind(kind: string): string {
  const normalized = kind.trim().toLowerCase();
  return CITATION_KIND_ALIASES[normalized as PhilCitationKind] ?? normalized;
}

export function normalizePhilCitation(citation: PhilCitation): PhilCitation {
  if (citation.kind === 'financial') {
    return {
      kind: 'transaction',
      transactionId: citation.transactionId,
      ...(citation.field !== undefined ? { field: citation.field } : {}),
      ...(citation.sourceClass !== undefined ? { sourceClass: citation.sourceClass } : {}),
    };
  }
  return citation;
}

const FINANCIAL_TX_META: CitationEntityMeta = Object.freeze({
  table: 'financial_transactions',
  primaryKey: 'id',
  amountColumns: Object.freeze(['amount']),
});

export const CITATION_ENTITY_META: Readonly<Partial<Record<PhilCitationKind, CitationEntityMeta>>> =
  Object.freeze({
    program: { table: 'nonprofit_programs', primaryKey: 'id', amountColumns: ['budget'] },
    outcome: {
      table: 'nonprofit_program_outcomes',
      primaryKey: 'id',
      amountColumns: ['metric_achieved', 'metric_target'],
    },
    opportunity: {
      table: 'grant_opportunities',
      primaryKey: 'id',
      amountColumns: ['amount_min', 'amount_max'],
    },
    chunk: { table: 'phil_knowledge_chunks', primaryKey: 'id', amountColumns: [] },
    foundation: {
      table: 'foundation_profiles',
      primaryKey: 'id',
      amountColumns: [
        'total_giving',
        'total_assets',
        'avg_grant_amount',
        'median_grant_amount',
        'min_grant_amount',
        'max_grant_amount',
      ],
    },
    financial: FINANCIAL_TX_META,
    transaction: FINANCIAL_TX_META,
    donation: {
      table: 'donations',
      primaryKey: 'id',
      amountColumns: ['amount', 'deductible_amount', 'deposited_amount'],
    },
    event: {
      table: 'nonprofit_events',
      primaryKey: 'id',
      amountColumns: ['budget', 'actual_revenue', 'actual_expense', 'ticket_price'],
    },
    campaign: { table: 'campaigns', primaryKey: 'id', amountColumns: ['goal', 'raised'] },
    team: { table: 'nonprofit_team', primaryKey: 'id', amountColumns: ['salary'] },
    nonprofit: {
      table: 'nonprofits',
      primaryKey: 'id',
      amountColumns: ['annual_revenue', 'annual_expenses', 'assets'],
    },
    sector: { table: 'phil_sector_knowledge_chunks', primaryKey: 'id', amountColumns: [] },
    grant_allocation: {
      table: 'grant_allocations',
      primaryKey: 'id',
      amountColumns: ['allocated_amount'],
    },
    grant: {
      table: 'nonprofit_grant_applications',
      primaryKey: 'id',
      amountColumns: ['amount_awarded', 'amount_requested'],
    },
    past_answer: { table: 'nonprofit_knowledge_base', primaryKey: 'id', amountColumns: [] },
    grant_application: {
      table: 'nonprofit_grant_applications',
      primaryKey: 'id',
      amountColumns: ['amount_requested', 'amount_awarded'],
    },
    fund: { table: 'nonprofit_funds', primaryKey: 'id', amountColumns: ['balance'] },
    budget: { table: 'budgets', primaryKey: 'id', amountColumns: ['total_amount'] },
    assertion: { table: 'phil_memory_entries', primaryKey: 'id', amountColumns: [] },
  });

export function getCitationEntityMeta(kind: PhilCitationKind): CitationEntityMeta | null {
  const canonical = CITATION_KIND_ALIASES[kind] ?? kind;
  return CITATION_ENTITY_META[canonical] ?? null;
}

// WAVE4-COMPAT: remove in W4-C1
export {
  isPhilCitation as isPhilV3Citation,
  normalizePhilCitation as normalizePhilV3Citation,
  PHIL_CITATION_KINDS as PHIL_V3_CITATION_KINDS,
};
