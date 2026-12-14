/**
 * Phil mission_edit skill typed io + pure helpers (Edge / Deno runtime).
 *
 * The `commits_on_approve` single-field Mission Ledger edit's type surface and
 * side-effect-free helpers. Per the distillation `<skill>.io.ts` pattern this module
 * is pure: no I/O, no provider, no DB, no `any`. It declares:
 *   - the edit input `MissionEditInput` (section + field + new value + a REQUIRED
 *     `rationale` + at least one `PhilV3Citation` + an optional `override`),
 *   - the loaded current value + the `RecentRevision` snapshot + `MissionEditCurrent`,
 *   - the `MissionEditWritePayload` (the EXACT single field the UPDATE touches, a TYPE
 *     invariant that CANNOT carry more than one field and CANNOT carry
 *     `source_system` / `updated_by` overrides; the port sets those),
 *   - the `MissionEditPort` interface,
 *   - the pure `evaluateEditGate(input, current)` decision
 *     (`editable` | `missing_rationale` | `missing_source` | `contradiction` |
 *     `missing`) + `editAbstainReason`, and
 *   - the bounded, em-dash-free user-visible copy.
 *
 * THE SINGLE-FIELD INVARIANT, expressed in the type system: `MissionEditWritePayload`
 * names exactly one `field` + its `newValue`. There is no second-field slot, no
 * `source_system` slot, and no `updated_by` slot, so the port can never widen a
 * single-field edit into a multi-field write or stamp a forged source from this path.
 *
 * THE EVIDENCE INVARIANT: a write is gated on a non-empty `rationale` AND at least one
 * `PhilV3Citation`; the gate refuses (`missing_rationale` / `missing_source`) otherwise.
 * A `newValue` that contradicts a recent revision is refused (`contradiction`) unless
 * the human sets `override`. Abstain over fabricate.
 *
 * No cross-runtime import. No `any`. No em dashes.
 */

import type { PhilV3Citation } from '../citation.ts';

/** The source-system marker the edit write carries (the port sets it; never the model). */
export const PHIL_EDIT_SOURCE_SYSTEM = 'phil' as const;
// WAVE4-COMPAT: remove in W4-C1
export const PHIL_V3_EDIT_SOURCE_SYSTEM = PHIL_EDIT_SOURCE_SYSTEM;

/** The kind tag the staged draftAction carries, so `commit()` can decode it. */
export const MISSION_EDIT_KIND = 'mission_edit' as const;

/** The Ledger sections an edit may target. Maps to the content table the port writes. */
export type MissionEditSection = 'mission' | 'pillar' | 'aspiration' | 'voice_profile';

/** The closed set of editable sections, for runtime validation. */
export const MISSION_EDIT_SECTIONS: readonly MissionEditSection[] = [
  'mission',
  'pillar',
  'aspiration',
  'voice_profile',
] as const;

/** True when a value is one of the editable sections. */
export function isMissionEditSection(value: unknown): value is MissionEditSection {
  return typeof value === 'string' && MISSION_EDIT_SECTIONS.includes(value as MissionEditSection);
}

// ─── Input ───────────────────────────────────────────────────────────────────

/**
 * The skill input: a SINGLE field revision. `rationale` is REQUIRED (the human's
 * reason for the change) and `citations` must carry at least one source. `entityId`
 * addresses the specific pillar / aspiration row for those sections (the mission and
 * voice_profile singletons ignore it). `override` lets the human confirm a change
 * that contradicts a recent revision.
 */
export interface MissionEditInput {
  nonprofitId: string;
  section: MissionEditSection;
  /** Required for `pillar` / `aspiration`; ignored for the singletons. */
  entityId?: string | null;
  /** The single content-table column to revise (e.g. `mission_statement`, `tone`). */
  field: string;
  /** The new value for that one field. */
  newValue: string;
  /** REQUIRED: the human's reason for the revision. An empty rationale is refused. */
  rationale: string;
  /** At least one source; an empty list is refused. */
  citations: PhilV3Citation[];
  /** Human override of a contradiction-with-a-recent-revision refusal. */
  override?: boolean;
}

// ─── Loaded current value + recent revision ─────────────────────────────────────

/**
 * The latest `mission_ledger_revisions` snapshot for the section, used as the
 * deterministic contradiction signal. `afterState` is the post-change JSONB the
 * trigger captured; the gate reads the edited field out of it to compare against the
 * proposed `newValue`. Null when the section has no revision history yet.
 */
export interface RecentRevision {
  revisionId: string;
  section: MissionEditSection;
  /** The trigger-captured post-change snapshot (keyed by content-table column). */
  afterState: Record<string, unknown> | null;
  createdAt: string;
}

/**
 * The loaded current state the gate reads: the row id (for the `ledger` citation +
 * the UPDATE address), the current value of the edited field, and the latest
 * revision. `exists` is false when the target row is absent (the gate returns
 * `missing`).
 */
export interface MissionEditCurrent {
  exists: boolean;
  /** The content-table row id (mission / voice singleton, or the pillar / aspiration row). */
  rowId: string | null;
  /** The current value of the edited field, or null when unset / row absent. */
  currentValue: string | null;
  recentRevision: RecentRevision | null;
}

// ─── Write payload (the EXACT single field the UPDATE touches) ──────────────────

/**
 * The single-field edit write payload. The port UPDATEs ONLY the one named `field`
 * on the addressed row (plus `updated_by` + `source_system`, which the port stamps,
 * NOT this payload). There is no second-field slot, no `source_system` slot, and no
 * `updated_by` slot here BY CONSTRUCTION: this is a TYPE invariant, not just a
 * runtime check. `rationale` rides the payload for the audit digest (the trigger does
 * NOT capture a reason; see the port doc-comment).
 */
export interface MissionEditWritePayload {
  nonprofitId: string;
  section: MissionEditSection;
  /** The addressed content-table row id. */
  rowId: string;
  /** Present only for `pillar` / `aspiration`; null for the singletons. */
  entityId: string | null;
  /** The ONE column the UPDATE sets. */
  field: string;
  /** The new value for that one column. */
  newValue: string;
  /** The human rationale (audit digest only; the trigger does not capture it). */
  rationale: string;
}

/** The port's edit result: whether the gated UPDATE matched a row + the audit row id. */
export interface MissionEditWriteResult {
  /** True when the gated UPDATE actually revised a row. */
  applied: boolean;
  section: MissionEditSection | null;
  field: string | null;
  rowId: string | null;
  auditId: string | null;
}

// ─── The injectable port ───────────────────────────────────────────────────────

/**
 * The injectable DB seam. The skill depends only on this interface; tests inject a
 * fake (no live DB), and the entrypoint injects the real service-role port.
 */
export interface MissionEditPort {
  /**
   * Read the current value of the edited field on the addressed content row plus the
   * latest `mission_ledger_revisions` row for the section. `exists: false` when the
   * target row is absent.
   */
  loadMissionField(input: MissionEditInput): Promise<MissionEditCurrent>;
  /**
   * UPDATE the ONE named field on the content table (setting `updated_by` = the JWT
   * actor + `source_system = 'phil'`) so the SECURITY DEFINER trigger appends the
   * revision, then write EXACTLY ONE audit row on a successful UPDATE. NEVER a direct
   * `mission_ledger_revisions` INSERT. Audit-after-successful-write.
   */
  applyMissionEdit(payload: MissionEditWritePayload): Promise<MissionEditWriteResult>;
}

// ─── The edit gate (pure) ───────────────────────────────────────────────────────

/**
 * The edit gate decision. `editable` is the ONLY decision that authorizes a write;
 * every other decision is a refuse (no write).
 */
export type EditGateDecision =
  | { kind: 'editable' }
  | { kind: 'missing_rationale' }
  | { kind: 'missing_source' }
  | { kind: 'contradiction' }
  | { kind: 'missing' };

/** Trim a string-or-nullish to a non-empty string, or null. */
export function trimOrNull(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/** Normalize a value for the deterministic contradiction comparison. */
function normalizeForCompare(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Read the prior value of the edited field out of the latest revision snapshot. The
 * trigger stores `after_state = to_jsonb(NEW)`, keyed by content-table column, so the
 * prior value is `afterState[field]`. Returns null when there is no snapshot, no such
 * field, or the value is not a string.
 */
export function priorFieldValue(revision: RecentRevision | null, field: string): string | null {
  if (!revision || !revision.afterState) return null;
  const raw = revision.afterState[field];
  return typeof raw === 'string' ? raw : null;
}

/**
 * The deterministic contradiction signal: the proposed `newValue` differs from the
 * latest revision's value for the SAME field. A simple value-difference-plus-recency
 * heuristic (no model-judged contradiction this slice). Returns false when there is
 * no prior value to compare against (a first edit is never a contradiction).
 */
export function contradictsRecentRevision(
  input: MissionEditInput,
  current: MissionEditCurrent,
): boolean {
  const prior = priorFieldValue(current.recentRevision, input.field);
  if (prior === null) return false;
  return normalizeForCompare(prior) !== normalizeForCompare(input.newValue);
}

/** True when the input carries at least one structurally valid-looking citation. */
export function hasSourceCitation(input: MissionEditInput): boolean {
  return Array.isArray(input.citations) && input.citations.length > 0;
}

/**
 * The pure edit gate. Order is load-bearing:
 *   1. an absent target row is `missing`,
 *   2. an empty `rationale` is `missing_rationale`,
 *   3. zero source citations is `missing_source`,
 *   4. a `newValue` that contradicts the latest revision (and `override` is not set)
 *      is `contradiction`,
 *   5. otherwise `editable`.
 *
 * Rationale + a source are required BEFORE any write; a contradiction without a human
 * override is refused (abstain over fabricate).
 */
export function evaluateEditGate(
  input: MissionEditInput,
  current: MissionEditCurrent,
): EditGateDecision {
  if (!current.exists) return { kind: 'missing' };
  if (trimOrNull(input.rationale) === null) return { kind: 'missing_rationale' };
  if (!hasSourceCitation(input)) return { kind: 'missing_source' };
  if (input.override !== true && contradictsRecentRevision(input, current)) {
    return { kind: 'contradiction' };
  }
  return { kind: 'editable' };
}

// ─── Write-payload builder (pure; the single-field invariant in code) ──────────

/**
 * Build the single-field write payload from the gated input + the loaded row id. It
 * carries the ONE field + its new value + the addressing ids + the rationale (for the
 * audit digest). It CANNOT carry a second field, `source_system`, or `updated_by`:
 * those slots do not exist on the type, so the port stamps `source_system='phil'`
 * and `updated_by=<JWT actor>` itself.
 */
export function buildEditPayload(input: MissionEditInput, rowId: string): MissionEditWritePayload {
  return {
    nonprofitId: input.nonprofitId,
    section: input.section,
    rowId,
    entityId: trimOrNull(input.entityId),
    field: input.field,
    newValue: input.newValue,
    rationale: (trimOrNull(input.rationale) ?? input.rationale).trim(),
  };
}

// ─── User-visible copy (bounded, em-dash-free, no domain) ──────────────────────

/** Bound on a single user-visible string. */
export const EDIT_TEXT_MAX = 240;

/** The em dash this copy must never contain (codepoint form so no raw glyph appears in source). */
const EM_DASH = String.fromCharCode(0x2014);

/** Strip any em dash and bound a user-visible string. Pure; never throws. */
export function boundEditText(value: string): string {
  const stripped = value.includes(EM_DASH) ? value.split(EM_DASH).join(', ') : value;
  const trimmed = stripped.trim();
  return trimmed.length > EDIT_TEXT_MAX ? trimmed.slice(0, EDIT_TEXT_MAX) : trimmed;
}

/** The edit refuse / success copy per gate decision. Names no domain, URL, or email. */
export function renderEditText(decision: EditGateDecision): string {
  switch (decision.kind) {
    case 'editable':
      return boundEditText(
        'I revised that one field in your Mission Ledger and kept the change in your revision history.',
      );
    case 'missing_rationale':
      return boundEditText(
        'I cannot revise the Ledger without a reason. Tell me why this should change, then I can make the edit.',
      );
    case 'missing_source':
      return boundEditText(
        'I cannot revise the Ledger without a source. Point me at where this comes from, then I can make the edit.',
      );
    case 'contradiction':
      return boundEditText(
        'This change contradicts a recent revision. Confirm an override if you are sure, and I will record it.',
      );
    case 'missing':
      return boundEditText('I could not find that Mission Ledger entry to revise.');
  }
}

/** The reason string the loop surfaces on an abstain (every non-editable case). */
export function editAbstainReason(decision: EditGateDecision): string | null {
  if (decision.kind === 'editable') return null;
  return renderEditText(decision);
}
