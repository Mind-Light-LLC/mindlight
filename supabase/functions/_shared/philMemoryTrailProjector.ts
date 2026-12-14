/**
 * The memory that may activate without a human.
 *
 * Per `docs/product/memory-phase-1-trail/DECISION-promotion.md`, memory is split
 * by HOW the sentence is produced, not by what it is about:
 *
 *   projection    a deterministic template filled from ONE event payload, with
 *                 no model anywhere in the path  -> active, provided
 *   distillation  a model reads a window and writes prose -> candidate, inferred
 *
 * That decision was made on live evidence, not taste: humans reject 64.3% of
 * model-distilled consolidation memories and 0% of structurally derived ones.
 *
 * THE HARD RULE THIS FILE EXISTS TO ENFORCE. A projection may state only what
 * its event already asserts. It may not say WHY, may not generalize across
 * events, and may not characterize. It is wrong only if the underlying row is
 * wrong, and the correction path is to fix the row.
 *
 * So there is no model call in this module and there must never be one. It
 * shares the event vocabulary with `philMemoryTrailNarrative.ts` and
 * deliberately shares none of its model path; that separation IS the decision.
 *
 * IDEMPOTENCE BY CONSTRUCTION. The nightly sweep re-reads overlapping windows,
 * so the same event is seen many times. On the live table `fingerprint` is
 * GENERATED ALWAYS AS (lower(btrim(regexp_replace(content, '\s+', ' ', 'g'))))
 * STORED, and `idx_phil_memory_entries_fingerprint_live` is UNIQUE on
 * (nonprofit_id, coalesce(assistant_key,''), memory_type, fingerprint) for
 * live statuses. So the identity IS the sentence: every template is
 * deterministic and embeds the event's own date and subject, so a re-run of the
 * same event renders the same sentence and collides (23505) instead of
 * duplicating. The row must NOT name `fingerprint`: Postgres refuses any
 * explicit value for a generated column with 428C9, which is how this writer
 * produced zero rows in prod until 2026-09-24 (MEM-1). The event identity is
 * carried in `structured_payload.trail_event_ids` and `source_refs` instead.
 * Consequence to keep in mind: rewording a template changes the sentence, so an
 * event still inside the window on the day of the reword is recorded again.
 */

import { writeProcedureCandidates, type ProceduralEvent } from './philV3/memoryProcedural.ts';
import {
  type DocumentEmbedder,
  embedMemoryRowsInline,
  realmUnitPayload,
} from './philMemoryWriterTyping.ts';
import {
  writeMemoryRows,
  type MemoryWriteError,
  type MemoryWriteResult,
  type MemoryWriterClient,
} from './philMemoryWriter.ts';

/**
 * ACTIVE projections written per org per run. Lower than it could be on
 * purpose: capped blast radius while the corpus is young.
 */
export const MAX_PROJECTIONS_PER_RUN = 25;

export interface ProjectableEvent {
  id: string;
  occurred_at: string;
  event_type: string;
  aggregate_id: string;
  payload: Record<string, unknown> | null;
}

export interface TrailProjection {
  /**
   * The sentence. Only what the event asserts. Deterministic per event, and the
   * table derives its dedupe fingerprint from it, so a re-run collides.
   */
  content: string;
  eventId: string;
  eventType: string;
  /** The event's own date (YYYY-MM-DD), the REALM `event_time_start`. */
  occurredOn: string;
}

function str(payload: Record<string, unknown>, key: string): string | null {
  const v = payload[key];
  if (typeof v === 'string' && v.trim()) return v.trim();
  if (typeof v === 'number') return String(v);
  return null;
}

function money(payload: Record<string, unknown>, key: string): string | null {
  const v = payload[key];
  if (typeof v !== 'number' || !Number.isFinite(v)) return null;
  return `$${v.toLocaleString('en-US')}`;
}

function day(iso: string): string {
  return iso.slice(0, 10);
}

/**
 * One template per event type. Every branch returns null when the payload does
 * not carry what the sentence needs, because a projection with a hole in it is
 * a sentence the event does not assert.
 */
type Template = (e: ProjectableEvent, p: Record<string, unknown>) => string | null;

const TEMPLATES: Readonly<Record<string, Template>> = Object.freeze({
  'program.created': (e, p) => {
    const name = str(p, 'name');
    return name ? `The program "${name}" was created on ${day(e.occurred_at)}.` : null;
  },
  'program.status_changed': (e, p) => {
    const name = str(p, 'name');
    const from = str(p, 'old_status');
    const to = str(p, 'new_status');
    return name && to
      ? `The program "${name}" changed status${from ? ` from ${from}` : ''} to ${to} on ${day(e.occurred_at)}.`
      : null;
  },
  'campaign.created': (e, p) => {
    const name = str(p, 'name');
    const goal = money(p, 'goal');
    return name
      ? `The campaign "${name}" was created on ${day(e.occurred_at)}${goal ? ` with a goal of ${goal}` : ''}.`
      : null;
  },
  'campaign.status_changed': (e, p) => {
    const name = str(p, 'name');
    const to = str(p, 'new_status');
    return name && to
      ? `The campaign "${name}" changed status to ${to} on ${day(e.occurred_at)}.`
      : null;
  },
  'grant_application.submitted': (e, p) => {
    const amount = money(p, 'amount_requested');
    return `A grant application was submitted on ${day(e.occurred_at)}${amount ? ` requesting ${amount}` : ''}.`;
  },
  'grant_application.decided': (e, p) => {
    const status = str(p, 'status');
    if (!status) return null;
    const requested = money(p, 'amount_requested');
    const awarded = money(p, 'amount_awarded');
    // "awarded" carries an amount; a decline states only the decision. The
    // event does not assert why, and neither does this sentence.
    const tail =
      status === 'awarded' && awarded
        ? ` and awarded ${awarded}`
        : requested
          ? ` on a request of ${requested}`
          : '';
    return `A grant application was ${status} on ${day(e.occurred_at)}${tail}.`;
  },
  'mission.revised': (e, p) => {
    const section = str(p, 'section');
    return section ? `The organization revised its ${section} on ${day(e.occurred_at)}.` : null;
  },
});

/**
 * Project one event, or null when this build has no template for it or the
 * payload cannot fill one.
 *
 * Deliberately NOT projected: team membership (a person is the subject and a
 * standing memory about an individual is a privacy decision, not a projection),
 * file uploads and donations (high volume, and donation.created already exists
 * as an event; a memory per gift is noise, not knowledge).
 */
export function projectTrailEvent(event: ProjectableEvent): TrailProjection | null {
  const template = TEMPLATES[event.event_type];
  if (!template) return null;
  const payload =
    event.payload && typeof event.payload === 'object' && !Array.isArray(event.payload)
      ? event.payload
      : {};
  const content = template(event, payload);
  if (!content) return null;
  return {
    content,
    eventId: event.id,
    eventType: event.event_type,
    occurredOn: day(event.occurred_at),
  };
}

/** Project a window. Unknown and unfillable events are skipped, never guessed. */
export function projectTrailEvents(events: ProjectableEvent[]): TrailProjection[] {
  const out: TrailProjection[] = [];
  for (const e of events) {
    const p = projectTrailEvent(e);
    if (p) out.push(p);
  }
  return out;
}

/** Event types this build can project, for tests and for the ledger. */
export function projectableEventTypes(): string[] {
  return Object.keys(TEMPLATES).sort();
}

/**
 * The row a projection becomes. ACTIVE and PROVIDED, which is the entire point:
 * no human approves it because no model wrote it.
 *
 * No `fingerprint` key: the column is GENERATED on the live table and an
 * explicit value is refused with 428C9 (see the module header).
 */
export function projectionRow(args: {
  nonprofitId: string;
  projection: TrailProjection;
  nowIso: string;
}): Record<string, unknown> {
  return {
    nonprofit_id: args.nonprofitId,
    assistant_key: 'phil',
    memory_type: 'semantic',
    scope: 'nonprofit',
    status: 'active',
    content: args.projection.content,
    // The org's own record, rendered. Not an AI inference.
    provided_or_inferred: 'provided',
    confidence: 1,
    importance: 3,
    pinned: false,
    visibility: 'team',
    domain_tags: [],
    structured_payload: {
      source_class: 'trail_projection',
      source: 'trail_projector',
      event_type: args.projection.eventType,
      trail_event_ids: [args.projection.eventId],
      projected_at: args.nowIso,
      // REALM unit. An `event`: one dated action the org's own record asserts,
      // timed by the event's date. memory_type stays 'semantic' on purpose: it is
      // part of the live dedupe index, so changing it would re-record every event.
      ...realmUnitPayload({
        text: args.projection.content,
        nodeKind: 'event',
        keywords: [/"([^"]+)"/.exec(args.projection.content)?.[1]],
        eventTimeStart: args.projection.occurredOn,
      }),
    },
    source_refs: [{ source: 'trail_projector', trail_event_ids: [args.projection.eventId] }],
    observed_at: args.nowIso,
    valid_from: args.nowIso,
    recorded_at: args.nowIso,
  };
}

/** Minimal client seam: the projector only ever inserts. */
export type ProjectionWriterClient = MemoryWriterClient;

/**
 * Write a window's projections as ACTIVE memory.
 *
 * BOUNDED, because this is the only path that writes customer-visible memory
 * with no human in the loop. IDEMPOTENT, because the generated fingerprint is
 * the deterministic sentence and the live unique index covers it, so a 23505 on
 * that index means the fact is already recorded. FAIL-SOFT, because a bad
 * window must degrade to fewer facts rather than to a flood or a lost
 * consolidation. But NOT SILENT: only that one collision counts as `deduped`.
 * Every other refusal (a 428C9 on a generated column, an RLS denial, a missing
 * acknowledgement) counts as `failed` and keeps its Postgres code and message
 * in `errors`, the same classification `writeMemoryRows` gives every other
 * memory writer. Counting every error as a dedupe is what hid MEM-1.
 */
export async function writeTrailProjections(args: {
  client: ProjectionWriterClient;
  nonprofitId: string;
  events: ProjectableEvent[];
  nowIso: string;
  maxPerRun?: number;
  /** Inline document embedder. `null` leaves vectors to the nightly sweep. */
  embed?: DocumentEmbedder | null;
}): Promise<MemoryWriteResult> {
  const max = args.maxPerRun ?? MAX_PROJECTIONS_PER_RUN;
  // The rows are built OUTSIDE the insert expression on purpose. Inline, the
  // schema scanner reads this module's own parameter names (`nonprofitId`,
  // `nowIso`) as columns of phil_memory_entries and fails the gate on
  // references that do not exist. Naming the rows first keeps the scanner
  // pointed at the real payload instead of at a call signature.
  const rows = projectTrailEvents(args.events)
    .slice(0, max)
    .map((projection) =>
      projectionRow({
        nonprofitId: args.nonprofitId,
        projection,
        nowIso: args.nowIso,
      }),
    );
  // Background writer: embed inline (fail-soft, deadline-bounded) so the rows
  // reach the ANN leg tonight, not only after the next sweep.
  const embedded = await embedMemoryRowsInline(rows, { embed: args.embed });
  return await writeMemoryRows(args.client, embedded.rows);
}

/**
 * Everything one Trail window becomes, in a single call.
 *
 * Both writers read the SAME window, so the caller fetches once and neither
 * re-reads. They stay SEPARATE FUNCTIONS because their postures are opposites: a
 * projection is ACTIVE and PROVIDED because it restates one event, a procedure is
 * CANDIDATE and INFERRED because it generalizes across many. Bundling the two
 * calls is bookkeeping. Bundling the two rules would be the mistake, and the hard
 * rule at the top of this file is exactly what forbids it.
 *
 * It lives here rather than in `philMemoryConsolidation.ts` for the same reason
 * `writeTrailProjections` does: that file is at its modularity cap. Measured, not
 * assumed. Calling both writers from there put it at 402 lines against a hard cap
 * of 400 and `modularity:gate` went red.
 */
export interface TrailMemoryWriteResult {
  projectionsWritten: number;
  projectionsDeduped: number;
  projectionsQuotaRejected: number;
  projectionsFailed: number;
  projectionErrors: MemoryWriteError[];
  proceduresWritten: number;
  proceduresDeduped: number;
  proceduresQuotaRejected: number;
  proceduresFailed: number;
  procedureErrors: MemoryWriteError[];
}

export async function writeTrailMemories(args: {
  client: ProjectionWriterClient;
  nonprofitId: string;
  /** The richer Trail row: a superset of ProjectableEvent, so both writers read it. */
  events: ProceduralEvent[];
  nowIso: string;
  embed?: DocumentEmbedder | null;
}): Promise<TrailMemoryWriteResult> {
  const projections = await writeTrailProjections(args);
  const procedures = await writeProcedureCandidates(args);
  return {
    projectionsWritten: projections.written,
    projectionsDeduped: projections.deduped,
    projectionsQuotaRejected: projections.quotaRejected,
    projectionsFailed: projections.failed,
    projectionErrors: projections.errors,
    proceduresWritten: procedures.written,
    proceduresDeduped: procedures.deduped,
    proceduresQuotaRejected: procedures.quotaRejected,
    proceduresFailed: procedures.failed,
    procedureErrors: procedures.errors,
  };
}
