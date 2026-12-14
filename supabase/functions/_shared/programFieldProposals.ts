// ═══════════════════════════════════════════════════════════════════════════
// PROGRAM FIELD PROPOSALS - an inbound field message or photo becomes a proposal
// ═══════════════════════════════════════════════════════════════════════════
// Stages unconfirmed counts, program metrics, low-confidence inventory counts,
// and individual participant observations into `public.program_field_proposals`
// (`status = 'pending'`) so a senior team member explicitly reviews, names or
// confirms the metric, and accepts before canonical records change.
//
// Invariants:
//   1. `metricName` is ALWAYS null on proposed outcomes/metrics: the reviewer
//      names what the count measures rather than accepting a silent AI guess.
//   2. Confidential participants (`people.restricted = true`) NEVER have raw
//      names or contact PII written into `program_field_proposals` JSONB, because
//      `program_field_proposals` has org-wide `SELECT` for `authenticated`.
//      Only `personId` / `enrollmentId` UUIDs are stored; display names resolve
//      server-side after checking `can_see_person` / leadership / ownership.
//
// Deno runtime. No import of app `src/`. No `any`. No em dashes.
// ═══════════════════════════════════════════════════════════════════════════

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import type {
  CountedPhotoItem,
  ExtractedFieldMap,
  VisionObservationExtraction,
} from './visionObservationExtract.ts';

/** Kinds of record an inbound field message can propose. Mirrors the table CHECK. */
export type FieldProposalKind = 'outcome_report';

/** Sub-mode carried inside `proposed.observationMode` while keeping table `kind = 'outcome_report'`. */
export type ProposalObservationMode =
  'outcome_text' | 'inventory_count' | 'program_metric' | 'individual_observation';

/** How sure anything is about this proposal. Mirrors the table CHECK. */
export type FieldProposalConfidence = 'unreviewed' | 'low' | 'medium' | 'high';

/** The staged change, in the shape the accept path reads and validates. */
export interface ProposedOutcome {
  /** The worker's message or photo observation summary. Redacted when restricted person applies. */
  summary: string;
  /** Suggested numeric count/measurement from text or vision, or null when ambiguous/none. */
  suggestedValue: number | null;
  /** Plain unit for `suggestedValue`, or null. */
  suggestedUnit: string | null;
  /** ALWAYS null until named by the human reviewer on accept. */
  metricName: null;
  /** When the observation occurred, ISO 8601. */
  occurredAt: string;
  /** Structured observation mode when derived from multimodal photo extraction. */
  observationMode?: ProposalObservationMode;
  /** Plain factual phrase describing what was counted/observed in the photo. */
  observedWhat?: string | null;
  /** Item-by-item count breakdown from vision. */
  countedItems?: CountedPhotoItem[];
  /** Key/value fields extracted from labels, rubrics, or sheets in the photo. */
  extractedFields?: ExtractedFieldMap;
  /** Movement direction when `observationMode === 'inventory_count'`. */
  direction?: 'inbound' | 'outbound';
  /** Linked participant UUID (`public.people.id`) for `individual_observation`. */
  personId?: string | null;
  /** Linked enrollment UUID (`public.program_enrollments.id`) for `individual_observation`. */
  enrollmentId?: string | null;
  /** Factual qualitative observation for a draft `case_notes` entry (redacted if restricted). */
  qualitativeObservation?: string | null;
  /** Vision model identifier for provenance (`case_notes.source_model`). */
  visionModel?: string | null;
  /** Raw vision confidence in [0, 1]. */
  visionConfidence?: number | null;
}

export interface FieldProposalEvidence {
  body: string;
  mediaUrl: string | null;
  /** Private storage path in `phil-attachments` when uploaded from Web / Case Sheet. */
  storagePath?: string | null;
  phone: string | null;
  workerName: string | null;
  channel: string;
  /** How `proposed` was derived, so a reviewer can audit the extraction. */
  derivation: string;
}

const INTEGER_PATTERN = /\b\d{1,3}(?:,\d{3})+\b|\b\d+\b/g;
const PLAIN_NOUN = /^[a-z][a-z-]{1,30}$/;
const NOT_A_UNIT = new Set([
  'and',
  'are',
  'at',
  'in',
  'is',
  'more',
  'new',
  'now',
  'of',
  'on',
  'or',
  'out',
  'per',
  'the',
  'to',
  'were',
  'with',
]);

export function extractSingleInteger(text: string): number | null {
  const source = typeof text === 'string' ? text : '';
  const matches = source.match(INTEGER_PATTERN);
  if (!matches || matches.length !== 1) return null;
  const parsed = Number.parseInt(matches[0].replace(/,/g, ''), 10);
  return Number.isFinite(parsed) ? parsed : null;
}

export function extractUnitAfterInteger(text: string): string | null {
  const source = typeof text === 'string' ? text : '';
  const matches = source.match(INTEGER_PATTERN);
  if (!matches || matches.length !== 1) return null;
  const index = source.indexOf(matches[0]);
  const rest = source.slice(index + matches[0].length).trim();
  const word = rest.split(/\s+/)[0] ?? '';
  const cleaned = word.replace(/[.,;:!?]+$/, '');
  if (!PLAIN_NOUN.test(cleaned)) return null;
  if (NOT_A_UNIT.has(cleaned)) return null;
  return cleaned;
}

export interface BuildOutcomeProposalArgs {
  body: string;
  mediaUrl?: string | null;
  phone?: string | null;
  workerName?: string | null;
  channel?: string;
  occurredAt?: string;
}

export interface BuiltProposal {
  proposed: ProposedOutcome;
  evidence: FieldProposalEvidence;
  confidence: FieldProposalConfidence;
}

export function buildOutcomeProposal(args: BuildOutcomeProposalArgs): BuiltProposal {
  const summary = (args.body ?? '').trim();
  const suggestedValue = extractSingleInteger(summary);
  const suggestedUnit = suggestedValue === null ? null : extractUnitAfterInteger(summary);

  const derivation =
    suggestedValue === null
      ? 'No single unambiguous integer in the message, so no value is suggested.'
      : `Suggested ${suggestedValue}${suggestedUnit ? ` ${suggestedUnit}` : ''} from the one integer in the message. The metric it belongs to is not derived.`;

  return {
    proposed: {
      summary,
      suggestedValue,
      suggestedUnit,
      metricName: null,
      occurredAt: args.occurredAt ?? new Date().toISOString(),
    },
    evidence: {
      body: summary,
      mediaUrl: args.mediaUrl ?? null,
      phone: args.phone ?? null,
      workerName: args.workerName ?? null,
      channel: args.channel ?? 'sms',
      derivation,
    },
    confidence: suggestedValue === null ? 'unreviewed' : 'low',
  };
}

/** Escape regex metacharacters when redacting a restricted participant's display name. */
function redactRestrictedNames(text: string, namesToRedact: readonly string[]): string {
  let out = text;
  for (const raw of namesToRedact) {
    const trimmed = raw.trim();
    if (trimmed.length < 2) continue;
    const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    out = out.replace(new RegExp(escaped, 'gi'), '[confidential participant]');
  }
  return out;
}

export interface BuildVisionProposalArgs {
  vision: VisionObservationExtraction;
  caption?: string | null;
  mediaUrl?: string | null;
  storagePath?: string | null;
  phone?: string | null;
  workerName?: string | null;
  channel: string;
  occurredAt?: string;
  personId?: string | null;
  enrollmentId?: string | null;
  /** When true, strips participant names from `proposed` and `evidence` before DB insert. */
  personRestricted?: boolean;
  redactNames?: readonly string[];
}

export function buildVisionProposal(args: BuildVisionProposalArgs): BuiltProposal {
  const { vision } = args;
  const observationMode: ProposalObservationMode =
    args.personId || vision.mode === 'individual_observation'
      ? 'individual_observation'
      : vision.mode === 'inventory_movement'
        ? 'inventory_count'
        : 'program_metric';

  const names = args.personRestricted
    ? [...(args.redactNames ?? []), ...(vision.personHint ? [vision.personHint] : [])]
    : [];

  const rawCaption = (args.caption ?? '').trim();
  const safeCaption = args.personRestricted ? redactRestrictedNames(rawCaption, names) : rawCaption;
  const safeSummaryBase = vision.summary || rawCaption || vision.observedWhat;
  const summary = args.personRestricted
    ? redactRestrictedNames(safeSummaryBase, names)
    : safeSummaryBase;
  const qualitative = vision.qualitativeObservation
    ? args.personRestricted
      ? redactRestrictedNames(vision.qualitativeObservation, names)
      : vision.qualitativeObservation
    : null;

  const breakdown =
    vision.countedItems.length > 0
      ? vision.countedItems.map((i) => `${i.count} ${i.unit} ${i.label}`).join(', ')
      : vision.totalCount !== null
        ? `${vision.totalCount}${vision.unit ? ` ${vision.unit}` : ''} (${vision.observedWhat})`
        : vision.observedWhat;

  const confPct = Math.round(vision.confidence * 100);
  const derivation = `Vision count (${vision.modelId}, ${confPct}% model confidence): ${
    args.personRestricted ? redactRestrictedNames(breakdown, names) : breakdown
  }. Unconfirmed until a reviewer names the metric and accepts.`;

  return {
    proposed: {
      summary,
      suggestedValue: vision.totalCount,
      suggestedUnit: vision.unit,
      metricName: null,
      occurredAt: args.occurredAt ?? new Date().toISOString(),
      observationMode,
      observedWhat: args.personRestricted
        ? redactRestrictedNames(vision.observedWhat, names)
        : vision.observedWhat,
      countedItems: vision.countedItems,
      extractedFields: vision.extractedFields,
      ...(observationMode === 'inventory_count' ? { direction: vision.direction } : {}),
      personId: args.personId ?? null,
      enrollmentId: args.enrollmentId ?? null,
      qualitativeObservation: qualitative,
      visionModel: vision.modelId,
      visionConfidence: vision.confidence,
    },
    evidence: {
      body: safeCaption || summary,
      mediaUrl: args.mediaUrl ?? null,
      storagePath: args.storagePath ?? null,
      phone: args.phone ?? null,
      workerName: args.workerName ?? null,
      channel: args.channel,
      derivation,
    },
    // AI vision extraction is still unreviewed by a human: never claim 'medium' or 'high' before review.
    confidence: vision.totalCount !== null ? 'low' : 'unreviewed',
  };
}

export interface InsertFieldProposalArgs {
  nonprofitId: string;
  programId: string | null;
  channelId: string | null;
  messageId: string | null;
  kind: FieldProposalKind;
  built: BuiltProposal;
}

export interface InsertFieldProposalResult {
  ok: boolean;
  id: string | null;
  error: string | null;
}

export async function insertFieldProposal(
  svc: SupabaseClient,
  args: InsertFieldProposalArgs,
): Promise<InsertFieldProposalResult> {
  if (!args.nonprofitId) return { ok: false, id: null, error: 'missing nonprofit' };
  const { data, error } = await svc
    .from('program_field_proposals')
    .insert({
      nonprofit_id: args.nonprofitId,
      program_id: args.programId,
      channel_id: args.channelId,
      message_id: args.messageId,
      kind: args.kind,
      proposed: args.built.proposed,
      evidence: args.built.evidence,
      confidence: args.built.confidence,
      status: 'pending',
    })
    .select('id')
    .single();

  if (error) return { ok: false, id: null, error: error.message ?? 'insert failed' };
  const id = data && typeof data === 'object' ? (data as { id?: unknown }).id : null;
  return { ok: true, id: typeof id === 'string' ? id : null, error: null };
}
