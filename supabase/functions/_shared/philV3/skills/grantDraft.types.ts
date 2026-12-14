import type { PhilV3Citation } from '../citation.ts';
import type { GrantLexiconTerm, MethodologySection } from '../knowledge/index.ts';

// ─── Input ──────────────────────────────────────────────────────────────────

/**
 * The skill input. `requestedSections` (NOFO question / section ids) is optional;
 * when omitted the skill drafts every parsed NOFO question on the opportunity.
 * `inlineSections` is the explicit path: the writing surface names the exact
 * deliverable the user has open, so drafting does not depend on the parsed-question
 * set (a DIFFERENT set, the clarifications meant for the program officer, which is
 * legitimately empty on many valid opportunities).
 */
export interface GrantDraftInput {
  opportunityId: string;
  requestedSections?: string[];
  inlineSections?: GrantDraftInlineSection[];
  sectionFocusId?: string;
  oneSectionAtATime?: boolean;
}

/**
 * One explicitly supplied section to draft, exactly as the writing surface sends
 * it: `id` is the caller's own section id (the write payload is keyed by it),
 * `text` is the prompt the funder asks, `section` is the human section label.
 */
export interface GrantDraftInlineSection {
  id: string;
  text: string;
  section?: string;
  wordLimit?: number | null;
  charLimit?: number | null;
}

/** One parsed NOFO question from `grant_opportunities.nofo_parsed_questions`. */
export interface NofoQuestion {
  id: string;
  text: string;
  section: string | null;
  type: string | null;
  wordLimit: number | null;
  charLimit?: number | null;
  requirements: string | null;
}

/** A workspace or NOFO question normalized for drafting with an explicit `charLimit`. */
export type DraftQuestion = NofoQuestion & {
  charLimit: number | null;
};

/** Seven canonical nonprofit org-fact domains covered during grant drafting. */
export type GrantOrgFactDomain =
  'mission' | 'programs' | 'outcomes' | 'budget' | 'staff' | 'past_grants' | 'board';

/** One unstated requirement from `grant_opportunities.hidden_requirements`. */
export interface HiddenRequirement {
  requirement: string;
  category: string | null;
  /** `dealbreaker` | `competitive_advantage` | `nice_to_have` (free-form). */
  severity: string | null;
  sourceContext: string | null;
  recommendation: string | null;
}

/** A Mission Ledger source row, carrying its resolvable ledger citation. */
export interface LedgerSource {
  /** Display content the prompt serializes (snippet-bounded). */
  snippet: string;
  citation: Extract<PhilV3Citation, { kind: 'ledger' }>;
  domain?: GrantOrgFactDomain;
}

/** An extended org-fact source hydrated into `GrantDraftSourcePack.ledger`. */
export interface OrgFactLedgerSource {
  domain: GrantOrgFactDomain;
  snippet: string;
  citation: Extract<PhilV3Citation, { kind: 'ledger' | 'chunk' | 'past_answer' }>;
}

/** Union of Mission Ledger entries and hydrated org-fact domain entries. */
export type GrantDraftLedgerItem = LedgerSource | OrgFactLedgerSource;

/** A `nonprofit_programs` source row, carrying its resolvable program citation. */
export interface ProgramSource {
  programId: string;
  name: string;
  snippet: string;
  citation: Extract<PhilV3Citation, { kind: 'program' }>;
}

/** A `nonprofit_program_outcomes` source row, carrying its outcome citation. */
export interface OutcomeSource {
  outcomeId: string;
  snippet: string;
  citation: Extract<PhilV3Citation, { kind: 'outcome' }>;
}

/** A `phil_knowledge_chunks` RAG source, carrying its chunk citation (+score). */
export interface ChunkSource {
  chunkId: string;
  snippet: string;
  citation: Extract<PhilV3Citation, { kind: 'chunk' }>;
}

/**
 * A GLOBAL `phil_sector_knowledge_chunks` RAG source, carrying its sector
 * citation (+score). `label` is the human source tag ("IRS Publication 1771
 * (p. 5)") the serialized pack line is prefixed with, so the model can name the
 * source it cites.
 */
export interface SectorSource {
  chunkId: string;
  label: string;
  snippet: string;
  citation: Extract<PhilV3Citation, { kind: 'sector' }>;
}

/**
 * One of the org's OWN previously-given grant answers, captured from an earlier
 * application into `nonprofit_knowledge_base` (`source_type='grant_answer'`).
 * `question` is the prompt it answered; `label` names the funder and year when
 * the capture recorded them, so a drafted sentence can be traced to the exact
 * application it borrowed language from, and a stale figure is visible as stale.
 */
export interface PastAnswerSource {
  entryId: string;
  question: string;
  label: string;
  snippet: string;
  citation: Extract<PhilV3Citation, { kind: 'past_answer' }>;
}

/** One solicitation evaluation criterion parsed from `solicitation_parsed.evaluation_criteria`. */
export interface ScoringCriterion {
  id: string;
  criterion: string;
  weight: number | null;
  maxPoints: number | null;
  description: string;
}

/** Deterministic coverage entry for a single RFP scoring criterion. */
export interface CriterionCoverageEntry {
  id: string;
  criterion: string;
  covered: boolean;
  matchedKeywords: string[];
  weight: number | null;
  maxPoints: number | null;
}

/** Rubric grade summary returned by `gradeSectionAgainstRubric`. */
export interface RubricGrade {
  overallScore: number;
  criteriaCoverage: CriterionCoverageEntry[];
  limitsOk: boolean;
  groundingOk: boolean;
  actionableGaps: string[];
  citationCount?: number;
  citationDensity?: number;
  uncitedSentences?: number;
  missingFacts?: string[];
  sectionId?: string;
}

/** Application-wide rubric grade returned by `gradeApplicationAgainstRubric`. */
export interface ApplicationRubricGrade extends RubricGrade {
  sections: Array<RubricGrade & { sectionId: string }>;
}

/** A field-level `grant_opportunities` source entry, carrying `[opportunity:<id>:<field>]`. */
export interface OpportunityFieldSource {
  field: string;
  snippet: string;
  citation: Extract<PhilV3Citation, { kind: 'opportunity' }>;
}

/** Structured RFP evaluation & eligibility context extracted from `solicitation_parsed`. */
export interface GrantDraftApplicationContext {
  opportunityId: string;
  applicationId?: string | null;
  scoringCriteria: ScoringCriterion[];
  rfpIntake?: Record<string, unknown> | null;
  eligibility?: string | null;
  financials?: Record<string, unknown> | null;
}

/** Optional lookup context for `GrantDraftPort.loadSourcePack` (e.g. uploaded non-catalog RFPs). */
export interface GrantDraftLoadOptions {
  applicationId?: string | null;
}

/** The opportunity facet of the pack: parsed questions + hidden requirements. */
export interface OpportunitySource {
  id: string;
  questions: NofoQuestion[];
  hiddenRequirements: HiddenRequirement[];
  scoringCriteria?: ScoringCriterion[];
}

/**
 * The org voice facet (Layer 2). A read-only, NON-citable hint that shapes the
 * WORDING and TONE of a draft (the org's own terms and voice). It is loaded by the
 * port for the OWN org and is null when no profile exists. Phase 4 only READS it
 * (the profile is written in Phase 5). It is NOT a citation source: it can never
 * satisfy a citation or assert a fact.
 */
export interface VoiceFacet {
  /** Short tone descriptors the org prefers (for example "warm", "plain-spoken"). */
  toneDescriptors: readonly string[];
  /** Org-preferred phrasings or program names the draft should adopt verbatim where natural. */
  preferredPhrasings: readonly string[];
  /** Terms the org avoids, so the draft does not reach for them. */
  avoidPhrasings: readonly string[];
  /**
   * Free-form house style: length defaults, pronoun choices, and the like.
   * Carried verbatim because it is prose written by the org about how it wants
   * to sound, and nothing else in the facet can hold it. Null when unset.
   */
  styleNotes: string | null;
}

/**
 * The NON-citable structure and wording facets that shape a draft: the optional
 * Layer 2 org voice, plus an optional methodology section. They are deliberately SEPARATE from the citable
 * source arrays below: they NEVER appear in `serializeSourcePack`, are NEVER
 * indexed by `indexPackCitations`, and do NOT count toward `hasCitableSource`, so
 * the model cannot cite them and they cannot satisfy the abstain gate.
 */
export interface GrantDraftGuidanceFacets {
  /**
   * Generic section methodology (rhetorical structure). Optional, and no drafting
   * skill supplies it since 2026-10-13: the strong tiers reproduced 35/35 of the
   * structure and 18/21 of the pitfalls without it (distillation audit), so it was
   * cut from the draft prompt path. Still rendered when a caller passes one.
   */
  methodology?: MethodologySection;
  /**
   * Accepted for compatibility and NEVER rendered. The lexicon used to reach the
   * prompt as "use the standard phrasing"; the models agree with the curated
   * definitions on 34/35 terms and the phrasings pulled drafts toward boilerplate.
   */
  lexicon?: readonly GrantLexiconTerm[];
  /** The org voice facet, or null when no profile exists. */
  voice: VoiceFacet | null;
}

/**
 * The bounded, structured source pack the model drafts from. Every non-opportunity
 * entry in the CITABLE arrays carries the typed `PhilV3Citation` that addresses its
 * live row, so the model can only cite ids that exist in the pack and
 * `resolveCitation` is an in-pack membership check (no second DB round trip).
 *
 * `guidance` (methodology / lexicon / voice) is OPTIONAL and explicitly NON-citable:
 * it shapes STRUCTURE and WORDING only. It is excluded from `hasCitableSource`,
 * `serializeSourcePack`, and `indexPackCitations` by construction, so a pack whose
 * ONLY content is guidance still abstains via the empty-Ledger gate.
 */
/** One indexed pack entry: the citation plus the snippet that backs it. */
export interface PackEntry {
  citation: PhilV3Citation;
  snippet: string;
}

export interface GrantDraftSourcePack {
  opportunity: OpportunitySource;
  ledger: GrantDraftLedgerItem[];
  programs: ProgramSource[];
  outcomes: OutcomeSource[];
  chunks: ChunkSource[];
  /** Field-level solicitation sources carrying `[opportunity:<id>:<field>]` citations. */
  opportunitySources?: OpportunityFieldSource[];
  /** Parsed RFP context including `scoringCriteria`, `rfp_intake`, eligibility, and financials. */
  applicationContext?: GrantDraftApplicationContext | null;
  /**
   * GLOBAL sector-corpus sources (citable, kind `sector`), appended AFTER the
   * org chunks: org-specific evidence outranks sector. Deliberately EXCLUDED
   * from `hasCitableSource` (like `guidance`), so sector guidance can never
   * make an org with no Ledger / program / outcome / chunk source draftable.
   * Optional so a pack built before this slice (or a lean test fake) is valid.
   */
  sector?: SectorSource[];
  /**
   * The org's OWN captured past grant answers (citable, kind `past_answer`).
   * UNLIKE sector, these DO count toward `hasCitableSource`: they are this
   * organisation's own prior words about its own work, which is exactly the
   * evidence the draft gate exists to require. An org with no ledger, programs
   * or outcomes but a filing cabinet of past applications is genuinely
   * draftable, and that is the whole point of capturing them.
   * Optional so a pack built before this slice (or a lean test fake) is valid.
   */
  pastAnswers?: PastAnswerSource[];
  /** NON-citable structure and wording guidance. Absent on packs built before Phase 4. */
  guidance?: GrantDraftGuidanceFacets;
  /**
   * NON-citable, advisory GRANT STRATEGY CONTEXT rendered from the org's recorded
   * grant-outcome learning signal (the learn-read-back). It is a pre-wrapped block
   * (`renderGrantStrategyNote`) that labels itself NOT-a-source / advisory-only, so
   * the cite-or-strip loop can never treat it as a citation source. Excluded from
   * `hasCitableSource`, `serializeSourcePack`, `indexPackCitations`, and the resolve
   * membership set by construction (it is a plain string, in none of the citable
   * arrays). Empty / absent when the learning flag is OFF or the org is cold, so the
   * prompt is byte-identical to before. Never introduces a claim into the answer.
   */
  strategyNote?: string | null;
}

// ─── Per-section model io ───────────────────────────────────────────────────

/** What the skill asks the provider to draft for one section. */
export interface GrantDraftSectionRequest {
  question: NofoQuestion;
  /** True when a `dealbreaker` hidden requirement maps to this section. */
  dealbreaker: boolean;
  /** Re-prompt index (0 = initial generate). */
  attempt: number;
}

/**
 * The model's per-section reply, parsed: the answer text and the citation ids it
 * claims to have used. The skill resolves each id against the pack (cite-or-strip).
 */
export interface GrantDraftSectionResult {
  /** The drafted answer text. */
  content: string;
  /** The citation ids the model claims back its factual sentences. */
  citations: PhilV3Citation[];
}

// ─── Write payload (the EXACT columns the upsert touches) ───────────────────

/** One answered question's value, matching the `question_answers` jsonb shape. */
export interface GrantDraftAnswerValue {
  content: string;
  word_count: number;
  ai_assisted: true;
  last_saved: string;
}

/** One citation ref, matching the `cited_evidence` jsonb array entry shape. */
export interface GrantDraftEvidenceRef {
  kind: string;
  ref_id: string;
  snippet: string;
  confidence: number;
}

/**
 * The write payload. The port upserts ONLY these columns plus the identity pair
 * on the unique key. `status`, `approved_by_user`, and `approved_at` are absent
 * by construction so the upsert can never touch them (which would fire the status
 * trigger / approval gate). This is a TYPE invariant.
 */
export interface GrantDraftWritePayload {
  nonprofitId: string;
  opportunityId: string;
  questionAnswers: Record<string, GrantDraftAnswerValue>;
  citedEvidence: Record<string, GrantDraftEvidenceRef[]>;
  /** new Date().toISOString() at write time. */
  philDraftedAt: string;
}

/** The port's write result: the upserted row id + the audit row id. */
export interface GrantDraftWriteResult {
  applicationId: string | null;
  auditId: string | null;
}

// ─── The injectable port ────────────────────────────────────────────────────

/**
 * The injectable DB seam. The skill depends only on this interface; tests inject
 * a fake (no live DB), and the entrypoint injects the real service-role port.
 */
export interface GrantDraftPort {
  /** Read the bounded, id-tagged source pack for this org + opportunity (or uploaded-RFP application). */
  loadSourcePack(
    nonprofitId: string,
    opportunityId: string | null,
    options?: GrantDraftLoadOptions,
  ): Promise<GrantDraftSourcePack>;
  /** Confirm a citation resolves to a live row in the loaded pack. False on doubt; never throws. */
  resolveCitation(citation: PhilV3Citation): Promise<boolean>;
  /**
   * Read the OWN org's voice facet (Layer 2). Returns null when no profile exists.
   * READ-ONLY: Phase 4 only reads it (the profile is written in Phase 5). This is a
   * NON-citable wording hint, never a citation source. Optional so a port built
   * before Phase 4 (or a read-only fake) need not implement it; the skill falls
   * back to methodology-only when it is absent or returns null.
   */
  loadVoiceProfile?(nonprofitId: string): Promise<VoiceFacet | null>;
  /**
   * Read this application's OWN workspace sections, so a chat-path draft can be keyed
   * by `grant_application_sections.id` the way the editor path already is. Optional for
   * the same reason as `loadVoiceProfile`: a port or fake built before this need not
   * implement it, and the skill falls back to the parsed NOFO questions when absent.
   */
  loadApplicationSections?(nonprofitId: string, opportunityId: string): Promise<WorkspaceSections>;
  /** Upsert the draft row on the unique key and write EXACTLY ONE audit row. */
  writeDraft(payload: GrantDraftWritePayload): Promise<GrantDraftWriteResult>;
}

/**
 * An application's live workspace sections, split by whether they are still empty.
 *
 * Both halves are needed and neither is derivable from the other here. `empty` is what a
 * chat-path draft should fill. `all` is what distinguishes "this opportunity has no
 * workspace yet", where falling back to the parsed NOFO questions is right, from "the
 * workspace exists and is fully written", where falling back would re-stage the answer
 * under ids that join no section row, which is the exact defect this pair exists to end.
 */
export interface WorkspaceSections {
  /** Every live (not soft-deleted) section, in `order_index` order. */
  all: NofoQuestion[];
  /** The subset carrying no `draft_content` yet. */
  empty: NofoQuestion[];
}
