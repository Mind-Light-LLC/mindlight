/**
 * Mission Ledger — Edge mirror types (Sprint 1.1 / 1.2 Wave 0).
 *
 * Hand-written mirror of the TypeScript shapes that Sprint 1.1's migration
 * (`supabase/migrations/{ts}_mission_ledger_foundation.sql`) will produce.
 * After the migration lands and `npm run types:supabase` regenerates
 * `src/types/supabase.ts`, this file will be re-derived from those Supabase
 * types (per the edge-mirror convention in AGENTS.md). Until then this is the
 * single source of truth that the bootstrapper consumes.
 *
 * Six tables (one row per org unless noted):
 *   - nonprofit_mission
 *   - nonprofit_pillars                  (3-9 rows per org)
 *   - nonprofit_aspirations              (north-star goals; pillar_id optional)
 *   - nonprofit_voice_profile
 *   - mission_ledger_revisions           (append-only via trigger)
 *   - phil_suggested_edits               (admin review queue)
 *
 * SOURCE ATTRIBUTION (load-bearing): every row the bootstrapper writes carries
 * a `source` discriminator plus an evidence pointer (URL, IRS feed snapshot
 * date + EIN, Candid query hash). This is the Mission Ledger evidence-first
 * contract — no claim without provenance. The bootstrapper never asserts
 * facts not present in its source corpus.
 */

// ─── Shared source-attribution shape ─────────────────────────────────────

/**
 * Discriminator for which public data source produced a starter-ledger row.
 * Kept narrow on purpose; Sprint 2.4 may add `email_corpus` for the voice
 * bootstrap. New values require a corresponding allowance in
 * docs/product/LEDGER_BOOTSTRAP_SOURCES.md (consent policy).
 */
export type LedgerSourceKind =
  | 'irs_990'
  | 'irs_bmf'
  | 'candid'
  | 'website_crawl'
  | 'admin_entry'
  | 'phil_suggestion'
  /** A past grant application the org uploaded, read for voice only (never for facts). */
  | 'prior_application'
  | 'manual';

/**
 * Per-field provenance shape that every bootstrapper-written row carries.
 *
 * The four-tuple { source, source_ref, source_confidence, ingested_at } is the
 * non-negotiable contract from MISSION_LEDGER.md §4 "Bootstrap policy". The
 * full evidence quote (when available) is included as a fifth, optional field
 * so admin review can render the underlying text without rejoining the source
 * tables.
 *
 * `source_attribution` in the four Ledger tables is a JSONB column keyed by
 * field name. Example for a mission row populated from a website crawl:
 *
 *   {
 *     "mission_statement": {
 *       "source": "website_crawl",
 *       "source_ref": "https://example.org",
 *       "source_confidence": "medium",
 *       "ingested_at": "2026-05-23T12:00:00.000Z",
 *       "evidence": "Our mission is to..."
 *     }
 *   }
 */
export interface LedgerSourceAttribution {
  /** Where this row came from. */
  source: LedgerSourceKind;
  /** Stable per-source citation (URL, snapshot date, query hash, etc.). */
  source_ref: string;
  /** Categorical confidence; bootstrapper picks per source. */
  source_confidence: 'low' | 'medium' | 'high';
  /** UTC ISO 8601 of when the bootstrapper ingested this row. */
  ingested_at: string;
  /** Short verbatim text/quote backing the row; truncated to ~600 chars by the orchestrator. */
  evidence: string | null;
}

/** Per-field source_attribution JSONB shape (keyed by Ledger column name). */
export type SourceAttributionMap = Record<string, LedgerSourceAttribution>;

// ─── nonprofit_mission ───────────────────────────────────────────────────

export interface MissionRow {
  nonprofit_id: string;
  mission_statement: string | null;
  vision_statement: string | null;
  theory_of_change: string | null;
  primary_population: string | null;
  problem_statement: string | null;
  geographic_scope: string | null;
  /** Per-field provenance map; empty object when nothing was sourced. */
  source_attribution: SourceAttributionMap;
}

// ─── nonprofit_pillars ───────────────────────────────────────────────────

export interface PillarRow {
  /** UUID; bootstrapper sets this in advance so aspirations + programs can FK to it. */
  id: string;
  nonprofit_id: string;
  /** Stable per-org slug; required by the schema (UNIQUE constraint on nonprofit_id+slug). */
  slug: string;
  name: string;
  description: string | null;
  /** Display order; bootstrapper assigns increasing 100..900 (matches schema default 100). */
  display_order: number;
  /** Set to null on insert; archive happens later via admin UI. */
  archived_at: string | null;
  source_attribution: SourceAttributionMap;
}

// ─── nonprofit_aspirations ───────────────────────────────────────────────

export interface AspirationRow {
  id: string;
  nonprofit_id: string;
  /** Optional FK; bootstrapper leaves null and lets admin attach during review. */
  pillar_id: string | null;
  /** Short, declarative; matches Mission Ledger doc §"Aspirations". */
  title: string;
  description: string | null;
  /** Free-form target horizon ('2030', 'Q4 2027', '5 years'). Null when no signal. */
  target_horizon: string | null;
  /** Optional measurable metric the aspiration is tracked against. */
  metric: string | null;
  /** retired_at marks a sunset goal; null while active. */
  retired_at: string | null;
  source_attribution: SourceAttributionMap;
}

// ─── nonprofit_voice_profile ─────────────────────────────────────────────

/** Voice example entry; matches the schema's jsonb array shape. */
export interface VoiceExample {
  label: string;
  text: string;
  captured_at: string;
}

export interface VoiceProfileRow {
  nonprofit_id: string;
  /** Tone descriptor ('warm', 'technical', 'urgent', etc.); null when no signal. */
  tone: string | null;
  /** Free-form style notes (length defaults, pronoun choices, etc.). */
  style_notes: string | null;
  /** Verbatim phrases the org uses; harvested from website body text. */
  do_examples: VoiceExample[];
  /** Anti-patterns; the bootstrapper does not infer these (admin-curated only). */
  dont_examples: VoiceExample[];
  /** Vocabulary preferences {prefer: ['client'], avoid: ['target']}; empty pre-Sprint 2.4. */
  vocabulary_preferences: Record<string, unknown>;
  source_attribution: SourceAttributionMap;
}

// ─── mission_ledger_revisions ────────────────────────────────────────────

/**
 * Append-only via trigger; the bootstrapper never inserts here directly. Rows
 * appear automatically when the bootstrapper writes/updates a ledger row.
 * Included here so consumers can typecheck reads if needed.
 */
export interface RevisionRow {
  id: string;
  nonprofit_id: string;
  /** Ledger section label; matches the migration's CHECK constraint. */
  section: 'mission' | 'pillar' | 'aspiration' | 'voice_profile';
  /** PK of the changed row. */
  entity_id: string;
  operation: 'insert' | 'update' | 'delete';
  /** Pre-change snapshot; NULL on insert. */
  before_state: Record<string, unknown> | null;
  /** Post-change snapshot; NULL on hard-delete. */
  after_state: Record<string, unknown> | null;
  reason: string | null;
  actor_id: string | null;
  actor_kind: 'user' | 'phil' | 'bootstrap' | 'system';
  created_at: string;
}

// ─── phil_suggested_edits ────────────────────────────────────────────────

/**
 * Phil's "I think this should change" inbox. The bootstrapper does NOT write
 * here — that is reserved for the in-conversation Phil suggestion path. Shape
 * is documented for completeness so the orchestrator can stay consistent.
 */
export interface SuggestedEditRow {
  id: string;
  nonprofit_id: string;
  target_table:
    'nonprofit_mission' | 'nonprofit_pillars' | 'nonprofit_aspirations' | 'nonprofit_voice_profile';
  target_row_pk: string | null;
  /** Patch Phil proposes; same shape as RevisionRow.payload. */
  proposed_payload: Record<string, unknown>;
  /** 'pending' until an admin acts on it. */
  status: 'pending' | 'accepted' | 'rejected' | 'superseded';
  reason: string | null;
  evidence: LedgerSourceAttribution | null;
  created_at: string;
  reviewed_at: string | null;
}

// ─── Bootstrapper composite payload ──────────────────────────────────────

/**
 * What the bootstrapper composes from IRS + Candid + website BEFORE any
 * insert runs. The `bootstrap` action writes this; `preview` returns it
 * untouched as a dry-run.
 *
 * One bootstrap run produces at most one row per ledger table (plus N pillars
 * and N aspirations). The orchestrator is responsible for de-duping when
 * multiple sources agree on the same field (e.g. IRS 990 mission text vs.
 * the homepage about-page).
 */
export interface StarterLedger {
  nonprofit_id: string;
  /** EIN used to query IRS + Candid; the orchestrator normalizes to 9 digits. */
  ein: string;
  /** Org website root, if known; null when the org has no `website_url`. */
  website_url: string | null;
  /** Mission/vision row to insert into `nonprofit_mission`. */
  mission: Omit<MissionRow, 'nonprofit_id'>;
  /** 3-9 pillars; sort_order is index. */
  pillars: Array<Omit<PillarRow, 'nonprofit_id'>>;
  /** N aspirations; pillar_id starts null and is matched up by admin. */
  aspirations: Array<Omit<AspirationRow, 'nonprofit_id'>>;
  /** Voice profile placeholder; bootstrapper only fills do_examples + persona. */
  voice_profile: Omit<VoiceProfileRow, 'nonprofit_id'>;
  /**
   * Per-source summary for the audit_logs row and the welcome banner UI.
   * Counts are post-dedupe.
   */
  source_mix: {
    irs_990: { used: boolean; row_count: number };
    candid: { used: boolean; row_count: number };
    website: { used: boolean; row_count: number };
  };
}

/**
 * Bootstrapper request body. The router enforces `verify_jwt = true`, so a
 * caller is always present; org membership is asserted inside the action.
 */
export interface BootstrapRequest {
  /** Target nonprofit; the caller must be a member with admin capability. */
  nonprofitId: string;
  /** Optional explicit override; default is `nonprofits.ein` if blank. */
  ein?: string;
  /** Optional explicit override; default is `nonprofits.website_url`. */
  websiteUrl?: string;
  /**
   * Source allowlist; defaults to all enabled sources. `'website_crawl'` and
   * `'website'` are accepted aliases (the MISSION_LEDGER.md §4 canonical token
   * is `'website_crawl'`; the scaffold shipped with `'website'`). The Docs
   * agent's `LEDGER_BOOTSTRAP_SOURCES.md` is the source of truth for consent —
   * the bootstrapper does NOT decide consent unilaterally.
   */
  sources?: Array<'irs_990' | 'candid' | 'website' | 'website_crawl'>;
}

/**
 * Result returned by the `bootstrap` action after rows have landed in the four
 * Ledger tables and an `audit_logs` row has been written.
 */
export interface BootstrapResult {
  ok: true;
  /** UUID of the `audit_logs` row written for this run; the admin-review UI keys off this. */
  draftRevisionId: string;
  /** Same shape as StarterLedger.source_mix. */
  sourceSummary: StarterLedger['source_mix'];
  /** Number of rows inserted into `nonprofit_pillars`. */
  pillarsCount: number;
  /** Wall-clock duration of the bootstrap run. */
  secondsElapsed: number;
}
