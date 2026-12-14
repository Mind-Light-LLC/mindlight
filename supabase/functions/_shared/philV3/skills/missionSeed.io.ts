/**
 * Phil mission_seed skill typed io + pure helpers (Edge / Deno runtime).
 *
 * The `commits_on_approve` Mission Ledger seed's type surface and side-effect-free
 * helpers. Per the distillation `<skill>.io.ts` pattern this module is pure: no I/O,
 * no provider, no DB, no `any`. It declares:
 *   - the seed input `MissionSeedInput` ({ nonprofitId, userContext? }),
 *   - the loaded `FoundationSourceRow` (the `foundation_profiles` 990-PF columns the
 *     seed may cite) and the `MissionSeedContext` (the foundation row + the user
 *     context + the resolved actor handle),
 *   - the staged `MissionSeedDraftPayload` (mission + pillars + aspirations + voice,
 *     each carrying a `PhilV3Citation`), the per-field `SeededField` wrapper,
 *   - the `MissionSeedPort` interface,
 *   - the pure `evaluateSeedSource(ctx)` abstain gate + `seedAbstainReason`, and
 *   - the bounded, em-dash-free user-visible copy.
 *
 * THE EVIDENCE INVARIANT, expressed in the types: every drafted Ledger field is a
 * `SeededField<T>` that REQUIRES a `PhilV3Citation`. A field with no source cannot be
 * represented as a `SeededField`, so cite-or-strip drops it; if nothing survives the
 * skill abstains. The allowed citation kinds are `foundation` (a 990-PF row) and
 * `user` (an explicit statement in the transcript); `ledger` is excluded because
 * seeding an empty Ledger cannot cite the Ledger.
 *
 * No cross-runtime import. No `any`. No em dashes.
 */

import type { PhilV3Citation } from '../citation.ts';
import type { SourceAttributionMap } from '../../missionLedger/types.ts';

/** The source-system marker every Ledger write this slice makes carries. */
export const PHIL_SOURCE_SYSTEM = 'phil' as const;
// WAVE4-COMPAT: remove in W4-C1
export const PHIL_V3_SOURCE_SYSTEM = PHIL_SOURCE_SYSTEM;

/** The kind tag the staged draftAction carries, so `commit()` can decode it. */
export const MISSION_SEED_KIND = 'mission_seed' as const;

// ─── Input ───────────────────────────────────────────────────────────────────

/**
 * The skill input: the org to seed plus an optional explicit user statement that can
 * ground a seed when the org is not a foundation. The model NEVER supplies a fact
 * here; `userContext` is a verbatim human statement from the transcript.
 */
export interface MissionSeedInput {
  nonprofitId: string;
  /** A verbatim human statement from the transcript, or null. */
  userContext?: string | null;
}

// ─── Loaded source (foundation_profiles 990-PF columns) ─────────────────────────

/**
 * The `public.foundation_profiles` (990-PF) columns the seed may cite. A 990-PF row
 * carries financial + geographic + topic data, NOT a mission sentence, so the seed
 * cites what it can (population / geographic scope from `topic_areas` /
 * `geographic_focus`) and leaves narrative fields null rather than fabricate.
 */
export interface FoundationSourceRow {
  /** foundation_profiles.id (a `foundation` citation points here). */
  id: string;
  ein: string;
  name: string;
  totalGiving: number | null;
  geographicFocus: string[];
  topicAreas: string[];
  granteeBudgetRange: string | null;
  dataSource: string | null;
  last990Filed: string | null;
}

/**
 * The org's own `nonprofits` record as a seed source. The live DB (attested
 * 2026-08-11) shows `foundation_profiles` holds 9 rows total while enriched org
 * rows broadly carry `description`, so without this source the seed abstained
 * for nearly every real org even though the workspace already described them.
 */
export interface OrgSeedRecord {
  rowId: string;
  name: string;
  missionStatement: string | null;
  description: string | null;
  tagline: string | null;
}

/**
 * The resolved seed context the gate reads: the foundation row (when the org has a
 * 990-PF profile), the user context (when supplied), the org's own record, and the
 * addressing identifiers. The actor + session ids let the io build a real `user`
 * citation without any I/O.
 */
export interface MissionSeedContext {
  nonprofitId: string;
  foundation: FoundationSourceRow | null;
  userContext: string | null;
  /** The org's own `nonprofits` record; null when the row is missing. */
  orgRecord: OrgSeedRecord | null;
  /** The authenticated session id (for a `user` citation). */
  sessionId: string;
  /** The inbound message id (for a `user` citation). */
  messageId: string;
}

// ─── Seeded field (a value that REQUIRES a citation) ────────────────────────────

/**
 * A single drafted Ledger value that carries its citation. A field with NO source
 * cannot be a `SeededField`, so the cite-or-strip step simply omits it. The value is
 * always a bounded, em-dash-free string.
 */
export interface SeededField {
  value: string;
  citation: PhilV3Citation;
}

/** A drafted pillar: a name + optional description, each the same one citation. */
export interface SeededPillar {
  slug: string;
  name: string;
  description: string | null;
  citation: PhilV3Citation;
}

/** A drafted aspiration: a title + optional description, carrying its citation. */
export interface SeededAspiration {
  title: string;
  description: string | null;
  citation: PhilV3Citation;
}

/**
 * The mission section the seed may draft. Each field is an OPTIONAL `SeededField`:
 * present only when a source backed it. An all-null mission contributes nothing.
 */
export interface SeededMission {
  missionStatement: SeededField | null;
  primaryPopulation: SeededField | null;
  geographicScope: SeededField | null;
  problemStatement: SeededField | null;
}

/** The voice section the seed may draft (tone only at this slice; cited). */
export interface SeededVoice {
  tone: SeededField | null;
}

// ─── Staged draft payload ───────────────────────────────────────────────────────

/**
 * The staged seed payload (on `draftAction`, decoded by `commit()`). It carries the
 * human-confirmed mission / pillars / aspirations / voice, each field cited, plus the
 * per-field `source_attribution` map the port stamps onto the content rows. The port
 * sets `source_system = 'phil'` and `updated_by = <JWT actor>` on the write; the
 * trigger appends the revision.
 */
export interface MissionSeedDraftPayload {
  kind: typeof MISSION_SEED_KIND;
  nonprofitId: string;
  mission: SeededMission;
  pillars: SeededPillar[];
  aspirations: SeededAspiration[];
  voice: SeededVoice;
  /** Per-field provenance the port writes onto each content row's source_attribution. */
  sourceAttribution: SourceAttributionMap;
}

/**
 * The port's seed result: which content tables actually took a write, how many
 * pillar / aspiration rows landed, and the single audit row id. `applied` is false
 * when nothing survived the write (a race or an empty payload), in which case no
 * audit row was written.
 */
export interface MissionSeedWriteResult {
  applied: boolean;
  nonprofitId: string | null;
  missionWritten: boolean;
  voiceWritten: boolean;
  pillarsInserted: number;
  aspirationsInserted: number;
  auditId: string | null;
}

// ─── The injectable port ───────────────────────────────────────────────────────

/**
 * The injectable DB seam. The skill depends only on this interface; tests inject a
 * fake (no live DB), and the entrypoint injects the real service-role port.
 */
export interface MissionSeedPort {
  /** Read the `foundation_profiles` 990-PF row for an org EIN. Null when absent. */
  loadFoundationSource(nonprofitId: string): Promise<FoundationSourceRow | null>;
  /**
   * Read the org's own `nonprofits` record (mission_statement / description /
   * tagline) as a seed source. Optional so a fake port or older caller need not
   * implement it; the gate then simply never selects the org-record source.
   */
  loadOrgSeedRecord?(nonprofitId: string): Promise<OrgSeedRecord | null>;
  /**
   * Write the staged seed to the Ledger CONTENT tables (the `applyStarterLedger`
   * upsert / insert pattern) so the SECURITY DEFINER `log_mission_ledger_revision()`
   * trigger appends the revisions, then write EXACTLY ONE audit row on a successful
   * write. NEVER a direct `mission_ledger_revisions` INSERT. Audit-after-success.
   */
  applyMissionSeed(payload: MissionSeedDraftPayload): Promise<MissionSeedWriteResult>;
}

// ─── The seed-source gate (pure) ────────────────────────────────────────────────

/**
 * The seed-source gate result. `seedable` is the ONLY decision that authorizes a
 * draft; `abstain` routes the human to manual Ledger entry (no write, no model call
 * beyond the cheap gate).
 */
export type SeedGateDecision =
  { kind: 'seedable'; source: 'foundation' | 'user' | 'org_record' } | { kind: 'abstain' };

/** True when an explicit user statement is present (trimmed, non-empty). */
export function hasUserContext(context: MissionSeedContext): boolean {
  return typeof context.userContext === 'string' && context.userContext.trim().length > 0;
}

/** True when the org's own record carries usable mission text. */
export function hasOrgRecordText(context: MissionSeedContext): boolean {
  const record = context.orgRecord;
  if (!record) return false;
  return [record.missionStatement, record.description, record.tagline].some(
    (value) => typeof value === 'string' && value.trim().length > 0,
  );
}

/**
 * The pure seed-source gate. Order is load-bearing:
 *   1. a `foundation_profiles` row is the strongest source -> `seedable` (foundation),
 *   2. else an explicit user statement -> `seedable` (user),
 *   3. else the org's own `nonprofits` record text -> `seedable` (org_record),
 *   4. else `abstain` (no source to seed from; route to manual entry).
 *
 * No source means abstain over fabricate: the seed never invents a mission.
 */
export function evaluateSeedSource(context: MissionSeedContext): SeedGateDecision {
  if (context.foundation) return { kind: 'seedable', source: 'foundation' };
  if (hasUserContext(context)) return { kind: 'seedable', source: 'user' };
  if (hasOrgRecordText(context)) return { kind: 'seedable', source: 'org_record' };
  return { kind: 'abstain' };
}

// ─── Citation builders (pure) ───────────────────────────────────────────────────

/** Build a `foundation` citation for a 990-PF field. */
export function foundationCitation(foundationId: string, field?: string): PhilV3Citation {
  return field ? { kind: 'foundation', foundationId, field } : { kind: 'foundation', foundationId };
}

/** Build a `user` citation for a verbatim transcript statement. */
export function userCitation(sessionId: string, messageId: string): PhilV3Citation {
  return { kind: 'user', sessionId, messageId };
}

/** Build a `nonprofit` citation for a field on the org's own record. */
export function orgRecordCitation(nonprofitId: string, field: string): PhilV3Citation {
  return { kind: 'nonprofit', nonprofitId, field };
}

// ─── Draft payload codec (pure; the cite-or-strip on decode) ────────────────────

/** Encode the staged seed payload onto the bounded `draftAction` mirror. */
export function payloadToSeedDraftAction(
  payload: MissionSeedDraftPayload,
): Record<string, unknown> {
  return {
    kind: MISSION_SEED_KIND,
    nonprofitId: payload.nonprofitId,
    payload: payload as unknown as Record<string, unknown>,
  };
}

/**
 * Decode a staged seed payload back from `draftAction` for `commit()`. Null when
 * absent or shape-invalid. Defensive: it re-runs cite-or-strip by requiring every
 * surviving field to carry a citation, so a tampered un-cited field can never reach
 * the port.
 */
export function draftActionToSeedPayload(
  draftAction: Record<string, unknown> | null | undefined,
): MissionSeedDraftPayload | null {
  if (!draftAction || draftAction.kind !== MISSION_SEED_KIND) return null;
  return decodeSeedPayload(draftAction.payload as Record<string, unknown> | null | undefined);
}

/** Shared decoder for a seed payload object (used by both the draftAction + the confirmed draft). */
export function decodeSeedPayload(
  raw: Record<string, unknown> | null | undefined,
): MissionSeedDraftPayload | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const p = raw as Record<string, unknown>;
  if (p.kind !== MISSION_SEED_KIND) return null;
  if (typeof p.nonprofitId !== 'string' || p.nonprofitId.trim().length === 0) return null;
  const sourceAttribution =
    typeof p.sourceAttribution === 'object' && p.sourceAttribution !== null
      ? (p.sourceAttribution as SourceAttributionMap)
      : {};
  return {
    kind: MISSION_SEED_KIND,
    nonprofitId: p.nonprofitId,
    mission: decodeSeedMission(p.mission),
    pillars: decodeSeedPillars(p.pillars),
    aspirations: decodeSeedAspirations(p.aspirations),
    voice: decodeSeedVoice(p.voice),
    sourceAttribution,
  };
}

/** Decode a `SeededField` (value + citation), or null. */
function decodeSeedField(raw: unknown): SeededField | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const f = raw as Record<string, unknown>;
  if (typeof f.value !== 'string' || f.value.trim().length === 0) return null;
  if (typeof f.citation !== 'object' || f.citation === null) return null;
  return { value: f.value, citation: f.citation as PhilV3Citation };
}

function decodeSeedMission(raw: unknown): SeededMission {
  const m = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  return {
    missionStatement: decodeSeedField(m.missionStatement),
    primaryPopulation: decodeSeedField(m.primaryPopulation),
    geographicScope: decodeSeedField(m.geographicScope),
    problemStatement: decodeSeedField(m.problemStatement),
  };
}

function decodeSeedVoice(raw: unknown): SeededVoice {
  const v = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  return { tone: decodeSeedField(v.tone) };
}

function decodeSeedPillars(raw: unknown): SeededPillar[] {
  if (!Array.isArray(raw)) return [];
  const rows: SeededPillar[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'object' || entry === null) continue;
    const p = entry as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string') continue;
    if (typeof p.citation !== 'object' || p.citation === null) continue;
    rows.push({
      slug: p.slug,
      name: p.name,
      description: typeof p.description === 'string' ? p.description : null,
      citation: p.citation as PhilV3Citation,
    });
  }
  return rows;
}

function decodeSeedAspirations(raw: unknown): SeededAspiration[] {
  if (!Array.isArray(raw)) return [];
  const rows: SeededAspiration[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'object' || entry === null) continue;
    const a = entry as Record<string, unknown>;
    if (typeof a.title !== 'string') continue;
    if (typeof a.citation !== 'object' || a.citation === null) continue;
    rows.push({
      title: a.title,
      description: typeof a.description === 'string' ? a.description : null,
      citation: a.citation as PhilV3Citation,
    });
  }
  return rows;
}

// ─── Input normalization (pure) ─────────────────────────────────────────────────

/** Trim a string-or-nullish to a non-empty string, or null. */
export function trimOrNull(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

// ─── User-visible copy (bounded, em-dash-free, no domain) ──────────────────────

/** Bound on a single user-visible string. */
export const SEED_TEXT_MAX = 240;

/** Bound on a single drafted Ledger field value. */
export const SEED_FIELD_MAX = 600;

/** The em dash this copy must never contain (codepoint form so no raw glyph appears in source). */
const EM_DASH = String.fromCharCode(0x2014);

/** Strip any em dash and bound a string to `max`. Pure; never throws. */
export function boundSeedText(value: string, max: number = SEED_TEXT_MAX): string {
  const stripped = value.includes(EM_DASH) ? value.split(EM_DASH).join(', ') : value;
  const trimmed = stripped.trim();
  return trimmed.length > max ? trimmed.slice(0, max) : trimmed;
}

/** Bound a drafted Ledger field value (longer cap than the user-visible copy). */
export function boundSeedField(value: string): string {
  return boundSeedText(value, SEED_FIELD_MAX);
}

/** The seed success / abstain copy. Names no domain, URL, or email. */
export function renderSeedText(decision: SeedGateDecision): string {
  if (decision.kind === 'seedable') {
    const bySource: Record<'foundation' | 'user' | 'org_record', string> = {
      foundation:
        'I drafted a starter Mission Ledger from your public 990-PF profile. Review it, then confirm to save it.',
      user: 'I drafted a starter Mission Ledger from what you told me. Review it, then confirm to save it.',
      org_record:
        'I drafted a starter Mission Ledger from your organization record. Review it, then confirm to save it.',
    };
    return boundSeedText(bySource[decision.source]);
  }
  return boundSeedText(
    'Nothing in your workspace or public record describes your work yet, so I have nothing to draft from. Tell me in a sentence or two what your organization does and I will draft your Mission Ledger from that, staged for your approval.',
  );
}

/** The reason string the loop surfaces on an abstain (the no-source gate case). */
export function seedAbstainReason(decision: SeedGateDecision): string | null {
  if (decision.kind === 'seedable') return null;
  return renderSeedText(decision);
}

/** Count the drafted fields that survived cite-or-strip (mission + voice + rows). */
export function countSeededFields(payload: MissionSeedDraftPayload): number {
  let count = 0;
  if (payload.mission.missionStatement) count += 1;
  if (payload.mission.primaryPopulation) count += 1;
  if (payload.mission.geographicScope) count += 1;
  if (payload.mission.problemStatement) count += 1;
  if (payload.voice.tone) count += 1;
  count += payload.pillars.length;
  count += payload.aspirations.length;
  return count;
}

/** Collect every citation a staged seed payload asserts (for the draft `citations`). */
export function collectSeedCitations(payload: MissionSeedDraftPayload): PhilV3Citation[] {
  const citations: PhilV3Citation[] = [];
  const push = (field: SeededField | null): void => {
    if (field) citations.push(field.citation);
  };
  push(payload.mission.missionStatement);
  push(payload.mission.primaryPopulation);
  push(payload.mission.geographicScope);
  push(payload.mission.problemStatement);
  push(payload.voice.tone);
  for (const pillar of payload.pillars) citations.push(pillar.citation);
  for (const aspiration of payload.aspirations) citations.push(aspiration.citation);
  return citations;
}
