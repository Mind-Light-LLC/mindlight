/**
 * Repeated Trail patterns become inferred procedure candidates with source citations.
 * A human must approve them. No model call or automatic promotion occurs here.
 *
 * Overlapping consolidation windows deduplicate on the sentence itself: on the
 * live table `phil_memory_entries.fingerprint` is GENERATED from `content`, and
 * `idx_phil_memory_entries_fingerprint_live` is unique on it for live statuses.
 * A row must therefore never name `fingerprint`; Postgres refuses the insert
 * with 428C9, which is how this writer produced zero rows in prod until
 * 2026-09-24 (MEM-2). The sentence is tally-free by design so the same pattern
 * always renders the same text and a re-run collides.
 */
import {
  writeMemoryRows,
  type MemoryWriteResult,
  type MemoryWriterClient,
} from '../philMemoryWriter.ts';
import {
  type DocumentEmbedder,
  embedMemoryRowsInline,
  realmUnitPayload,
} from '../philMemoryWriterTyping.ts';

/** A Trail event as `trail_list_for_org` returns it (created_by included). */
export interface ProceduralEvent {
  id: string;
  occurred_at: string;
  event_type: string;
  aggregate_type: string;
  aggregate_id: string;
  payload: Record<string, unknown> | null;
  created_by?: string | null;
  actor_kind?: string | null;
}

/** The three shapes of repetition this build can recognize. */
export type ProcedureKind = 'sequence' | 'transition' | 'owner';

export interface ProcedureCandidate {
  /** The sentence. States the practice, never the tally. */
  content: string;
  /**
   * Stable per PATTERN. Orders candidates deterministically and is recorded as
   * `structured_payload.pattern_key` for provenance. It is NOT the table's
   * `fingerprint` column, which is generated from `content` and not writable.
   */
  patternKey: string;
  kind: ProcedureKind;
  /** How many distinct aggregates (or events, for `owner`) back the pattern. */
  support: number;
  /** The events this pattern was read from, for source_refs. */
  eventIds: string[];
}

/**
 * How many times a thing must recur before it is a procedure rather than a
 * coincidence. Two is an accident; three is how they do it.
 */
export const MIN_PATTERN_SUPPORT = 3;

/** Candidates written per org per run. Capped while the corpus is young. */
export const MAX_PROCEDURES_PER_RUN = 5;

/** Share of a step one actor must hold before it reads as that person's job. */
export const OWNER_DOMINANCE = 0.8;

/** Trail event ids kept on a row. A citation list, not an archive. */
const MAX_CITED_EVENTS = 20;

/** Plural subject per aggregate type. Unknown types are skipped, never guessed. */
const SUBJECTS: Readonly<Record<string, string>> = Object.freeze({
  program: 'programs',
  grant_application: 'grant applications',
  campaign: 'campaigns',
});

/** Short phrase per event type, for rendering a sequence as a path. */
const STEPS: Readonly<Record<string, string>> = Object.freeze({
  'program.created': 'created',
  'program.updated': 'edited',
  'program.status_changed': 'moved to a new status',
  'grant_application.created': 'started',
  'grant_application.submitted': 'submitted',
  'grant_application.decided': 'decided',
  'campaign.created': 'created',
  'campaign.status_changed': 'moved to a new status',
});

/** The work an `owner` pattern can describe. Subjectless by construction. */
const OWNED_WORK: Readonly<Record<string, string>> = Object.freeze({
  'grant_application.submitted': 'submitting grant applications',
  'grant_application.decided': 'recording grant decisions',
  'program.created': 'setting up new programs',
  'program.status_changed': 'changing a program status',
  'campaign.created': 'setting up campaigns',
  'mission.revised': 'revising the mission ledger',
});

function str(payload: Record<string, unknown> | null, key: string): string | null {
  const v = payload?.[key];
  return typeof v === 'string' && v.trim() ? v.trim() : null;
}

/** Confidence rises with support and is capped: a count is not a certainty. */
function confidenceFor(support: number): number {
  return Math.min(0.9, 0.5 + 0.1 * (support - MIN_PATTERN_SUPPORT));
}

/** Chronological ascending. The RPC returns newest first. */
function chronological(events: ProceduralEvent[]): ProceduralEvent[] {
  return [...events].sort((a, b) => a.occurred_at.localeCompare(b.occurred_at));
}

interface Group {
  support: number;
  eventIds: string[];
}

/** Fold keyed observations into a support count plus a bounded citation list. */
function tally(entries: Array<{ key: string; unit: string; eventId: string }>): Map<string, Group> {
  const units = new Map<string, Set<string>>();
  const ids = new Map<string, string[]>();
  for (const entry of entries) {
    const seen = units.get(entry.key) ?? new Set<string>();
    seen.add(entry.unit);
    units.set(entry.key, seen);
    const list = ids.get(entry.key) ?? [];
    if (list.length < MAX_CITED_EVENTS) list.push(entry.eventId);
    ids.set(entry.key, list);
  }
  const out = new Map<string, Group>();
  for (const [key, seen] of units) {
    out.set(key, { support: seen.size, eventIds: ids.get(key) ?? [] });
  }
  return out;
}

/**
 * SEQUENCE: the path an aggregate travels. Grouped per aggregate, reduced to its
 * ordered distinct steps, then counted across DISTINCT aggregates, because the
 * same grant moving twice is one grant and not a practice.
 *
 * An aggregate carrying any step this build has no phrase for is dropped whole
 * rather than rendered with a hole, matching the projector: a path missing a
 * stage is a different path, not the same one shortened.
 */
function deriveSequences(events: ProceduralEvent[]): ProcedureCandidate[] {
  const byAggregate = new Map<string, ProceduralEvent[]>();
  for (const e of events) {
    if (!SUBJECTS[e.aggregate_type] || !e.aggregate_id) continue;
    const bucket = byAggregate.get(e.aggregate_id) ?? [];
    bucket.push(e);
    byAggregate.set(e.aggregate_id, bucket);
  }

  const entries: Array<{ key: string; unit: string; eventId: string }> = [];
  for (const [aggregateId, bucket] of byAggregate) {
    const steps: string[] = [];
    let usable = true;
    for (const e of chronological(bucket)) {
      const step = STEPS[e.event_type];
      if (!step) {
        usable = false;
        break;
      }
      if (steps[steps.length - 1] !== step) steps.push(step);
    }
    // One step is a fact about an event, which the projector already records.
    if (!usable || steps.length < 2) continue;
    const key = `${bucket[0].aggregate_type}|${steps.join('>')}`;
    for (const e of bucket) entries.push({ key, unit: aggregateId, eventId: e.id });
  }

  const out: ProcedureCandidate[] = [];
  for (const [key, group] of tally(entries)) {
    if (group.support < MIN_PATTERN_SUPPORT) continue;
    const [aggregateType, path] = key.split('|');
    const steps = path.split('>');
    out.push({
      content:
        `Here, ${SUBJECTS[aggregateType]} follow the same path: ` +
        `${steps.slice(0, -1).join(', ')}, then ${steps[steps.length - 1]}.`,
      patternKey: `procedure:sequence:${aggregateType}:${path}`,
      kind: 'sequence',
      support: group.support,
      eventIds: group.eventIds,
    });
  }
  return out;
}

/**
 * TRANSITION: a status move made routinely. Counted across distinct aggregates
 * for the same reason as above, so one indecisive program cannot invent a policy.
 */
function deriveTransitions(events: ProceduralEvent[]): ProcedureCandidate[] {
  const entries: Array<{ key: string; unit: string; eventId: string }> = [];
  for (const e of events) {
    if (!e.event_type.endsWith('.status_changed') || !SUBJECTS[e.aggregate_type]) continue;
    const from = str(e.payload, 'old_status');
    const to = str(e.payload, 'new_status');
    if (!from || !to || from === to) continue;
    entries.push({
      key: `${e.aggregate_type}|${from}|${to}`,
      unit: e.aggregate_id,
      eventId: e.id,
    });
  }

  const out: ProcedureCandidate[] = [];
  for (const [key, group] of tally(entries)) {
    if (group.support < MIN_PATTERN_SUPPORT) continue;
    const [aggregateType, from, to] = key.split('|');
    out.push({
      content: `Here, ${SUBJECTS[aggregateType]} are routinely moved from "${from}" to "${to}".`,
      patternKey: `procedure:transition:${aggregateType}:${from}>${to}`,
      kind: 'transition',
      support: group.support,
      eventIds: group.eventIds,
    });
  }
  return out;
}

/**
 * OWNER: a step one person consistently performs. This is the roadmap's "who
 * signs off on what", stated at the only granularity the Trail can prove without
 * a roster lookup, and WITHOUT a subject (see the module header).
 *
 * Only `actor_kind === 'human'` events count. A step performed by Scout, a cron
 * or a webhook is concentrated on one actor by definition, and reporting that as
 * somebody's job would be false in the most confident possible way.
 *
 * The pattern key names the step alone, not the person. Staff change; that the
 * step has a single owner is the durable fact, and re-keying on the actor would
 * mint a second row saying the same thing the week someone new took it over.
 */
function deriveOwners(events: ProceduralEvent[]): ProcedureCandidate[] {
  const byType = new Map<string, Map<string, string[]>>();
  for (const e of events) {
    if (!OWNED_WORK[e.event_type] || e.actor_kind !== 'human') continue;
    const actor = typeof e.created_by === 'string' && e.created_by.trim() ? e.created_by : null;
    if (!actor) continue;
    const actors = byType.get(e.event_type) ?? new Map<string, string[]>();
    const ids = actors.get(actor) ?? [];
    if (ids.length < MAX_CITED_EVENTS) ids.push(e.id);
    actors.set(actor, ids);
    byType.set(e.event_type, actors);
  }

  const out: ProcedureCandidate[] = [];
  for (const [eventType, actors] of byType) {
    let total = 0;
    let top: { actor: string; ids: string[] } | null = null;
    for (const [actor, ids] of actors) {
      total += ids.length;
      if (!top || ids.length > top.ids.length) top = { actor, ids };
    }
    if (!top || total < MIN_PATTERN_SUPPORT) continue;
    if (top.ids.length / total < OWNER_DOMINANCE) continue;
    out.push({
      content: `Here, ${OWNED_WORK[eventType]} is consistently the same person's job.`,
      patternKey: `procedure:owner:${eventType}`,
      kind: 'owner',
      support: top.ids.length,
      eventIds: top.ids,
    });
  }
  return out;
}

/**
 * Derive every procedure a window supports, strongest first.
 *
 * Ordering is deterministic (support desc, then pattern key) so the per-run cap
 * drops the WEAKEST patterns rather than whichever the Map happened to yield
 * last, and so a re-run over the same window writes the same set.
 */
export function deriveProcedures(events: ProceduralEvent[]): ProcedureCandidate[] {
  const rows = Array.isArray(events) ? events.filter((e) => e && typeof e.id === 'string') : [];
  return [...deriveSequences(rows), ...deriveTransitions(rows), ...deriveOwners(rows)].sort(
    (a, b) => b.support - a.support || a.patternKey.localeCompare(b.patternKey),
  );
}

/** Pattern kinds this build can recognize, for tests and for the ledger. */
export function procedureKinds(): ProcedureKind[] {
  return ['owner', 'sequence', 'transition'];
}

/** The plural subject a pattern key is about (`grant applications`), or null. */
function procedureSubject(patternKey: string): string | null {
  const target = patternKey.split(':')[2] ?? '';
  return SUBJECTS[target.split('.')[0]] ?? null;
}

/**
 * The row a procedure becomes. CANDIDATE and INFERRED, which is the point: a
 * generalization never takes the projector's auto-active path.
 */
export function procedureRow(args: {
  nonprofitId: string;
  candidate: ProcedureCandidate;
  nowIso: string;
}): Record<string, unknown> {
  return {
    nonprofit_id: args.nonprofitId,
    assistant_key: 'phil',
    conversation_id: null,
    profile_id: null,
    memory_type: 'procedural',
    scope: 'nonprofit',
    status: 'candidate',
    // No `fingerprint` key: the live column is generated from this content.
    content: args.candidate.content,
    // Read off repetition across events, not asserted by any one of them.
    provided_or_inferred: 'inferred',
    confidence: confidenceFor(args.candidate.support),
    importance: 4,
    pinned: false,
    visibility: 'team',
    domain_tags: [],
    structured_payload: {
      source_class: 'trail_procedure',
      source: 'procedural_deriver',
      pattern_kind: args.candidate.kind,
      pattern_key: args.candidate.patternKey,
      // The tally lives HERE and never in `content`, so a moving count cannot
      // change the sentence and therefore cannot defeat the generated
      // fingerprint dedupe.
      pattern_support: args.candidate.support,
      trail_event_ids: args.candidate.eventIds,
      approval_state: 'candidate',
      derived_at: args.nowIso,
      // REALM unit. A `fact`: a standing practice read across many events, so it
      // has no single date. The keyword is what the practice is about.
      ...realmUnitPayload({
        text: args.candidate.content,
        nodeKind: 'fact',
        keywords: [procedureSubject(args.candidate.patternKey)],
      }),
    },
    source_refs: [{ source: 'procedural_deriver', trail_event_ids: args.candidate.eventIds }],
    observed_at: args.nowIso,
    valid_from: args.nowIso,
    recorded_at: args.nowIso,
  };
}

/** Minimal client seam: the deriver only ever inserts. */
export type ProcedureWriterClient = MemoryWriterClient;

/**
 * Write a window's procedures as CANDIDATE memory.
 *
 * BOUNDED by `maxPerRun`, IDEMPOTENT through the generated-fingerprint index, and FAIL-SOFT
 * so a bad window degrades to fewer candidates rather than losing the org's whole
 * consolidation. Same three properties as `writeTrailProjections`, and for the
 * same reasons; the difference is only that nothing here reaches a person until
 * one approves it.
 */
export async function writeProcedureCandidates(args: {
  client: ProcedureWriterClient;
  nonprofitId: string;
  events: ProceduralEvent[];
  nowIso: string;
  maxPerRun?: number;
  /** Inline document embedder. `null` leaves vectors to the nightly sweep. */
  embed?: DocumentEmbedder | null;
}): Promise<MemoryWriteResult> {
  const max = args.maxPerRun ?? MAX_PROCEDURES_PER_RUN;
  if (!Number.isSafeInteger(max) || max < 0 || max > MAX_PROCEDURES_PER_RUN) {
    throw new RangeError(`maxPerRun must be an integer from 0 to ${MAX_PROCEDURES_PER_RUN}`);
  }
  const candidates = deriveProcedures(args.events).slice(0, max);
  const rows = candidates.map((candidate) =>
    procedureRow({
      nonprofitId: args.nonprofitId,
      candidate,
      nowIso: args.nowIso,
    }),
  );
  // Background writer: embed inline, fail-soft and deadline-bounded.
  const embedded = await embedMemoryRowsInline(rows, { embed: args.embed });
  return writeMemoryRows(args.client, embedded.rows);
}
