/**
 * Activity tab rules with no React: label filter pills and their counts, hiding
 * automatic health checks, collapsing a voice recording's fragments into one row,
 * and the turn panel's facts. Unknown stays unknown (DR-006): a latency or a
 * record count the log does not hold reads "Not recorded", never zero.
 */
import type { PhilTranscriptRow } from '@api';
import {
  clip,
  doorLabel,
  formatWhen,
  turnActorLabel,
  turnResult,
  type ResultTone,
} from './philPageModel';

/** What a turn's label says and why. `kind` is the machine key the filters and grouping read. */
export interface TurnLabel {
  kind: string;
  label: string;
  tone: ResultTone;
  /** One plain sentence on why the turn got this label; null when nothing says why. */
  reason: string | null;
}

export interface ActivityRow {
  id: string;
  createdAt: string;
  who: string;
  door: string;
  /** The question, clipped to one line for the list. */
  asked: string;
  /** The question as asked, for the turn panel. */
  question: string;
  /** Phil's reply as recorded; null when the log holds none. */
  reply: string | null;
  result: TurnLabel;
  /** One conversation: the same person through the same door. */
  sessionKey: string;
  /** Unknown is null, never zero (DR-006). */
  latencyMs: number | null;
  citationCount: number | null;
}

export const buildActivityRows = (
  turns: readonly PhilTranscriptRow[],
  team?: unknown,
  viewerId?: string | null,
): ActivityRow[] =>
  turns.map((turn) => {
    const reply = typeof turn.answer === 'string' && turn.answer.trim() ? turn.answer : null;
    const status = turn.status.trim();
    return {
      id: turn.id,
      createdAt: turn.createdAt,
      who: turnActorLabel(turn.userId, team, viewerId),
      door: doorLabel(turn.channel),
      asked: clip(turn.question) || 'No question recorded',
      question: turn.question.trim() || 'No question recorded',
      reply,
      result: {
        ...turnResult(turn.status),
        kind: status || 'unrecorded',
        reason: status ? `The turn log recorded this turn as ${status}.` : null,
      },
      sessionKey: `${turn.userId ?? 'unknown'}|${turn.channel}`,
      latencyMs: null,
      citationCount: null,
    };
  });

/** The turn label kinds this tab treats specially (philTurnOutcome's kinds). */
export const FRAGMENT_KIND = 'fragment';
export const HEALTH_CHECK_KIND = 'health_check';

export interface LabelFilter {
  label: string;
  count: number;
  tone: ResultTone;
}

/** The rows a viewer sees before any label filter: health checks only when asked for. */
export const withoutHealthChecks = (
  rows: readonly ActivityRow[],
  showChecks: boolean,
): ActivityRow[] =>
  showChecks ? [...rows] : rows.filter((row) => row.result.kind !== HEALTH_CHECK_KIND);

/** One pill per label present, most turns first, then by name. */
export function labelFilters(rows: readonly ActivityRow[]): LabelFilter[] {
  const byLabel = new Map<string, LabelFilter>();
  for (const row of rows) {
    const known = byLabel.get(row.result.label);
    if (known) known.count += 1;
    else
      byLabel.set(row.result.label, { label: row.result.label, count: 1, tone: row.result.tone });
  }
  return [...byLabel.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

export const filterByLabel = (rows: readonly ActivityRow[], label: string | null): ActivityRow[] =>
  label === null ? [...rows] : rows.filter((row) => row.result.label === label);

export type ActivityItem =
  { type: 'turn'; row: ActivityRow } | { type: 'fragments'; key: string; rows: ActivityRow[] };

/**
 * Runs of two or more consecutive voice fragments from one conversation become
 * one group row. A lone fragment stays a turn row, so nothing is hidden.
 */
export function collapseFragments(rows: readonly ActivityRow[]): ActivityItem[] {
  const items: ActivityItem[] = [];
  let run: ActivityRow[] = [];
  const flush = () => {
    const [first] = run;
    if (first && run.length > 1)
      items.push({ type: 'fragments', key: `fragments:${first.id}`, rows: run });
    else run.forEach((row) => items.push({ type: 'turn', row }));
    run = [];
  };
  for (const row of rows) {
    if (row.result.kind !== FRAGMENT_KIND) {
      flush();
      items.push({ type: 'turn', row });
      continue;
    }
    if (run[0] && run[0].sessionKey !== row.sessionKey) flush();
    run.push(row);
  }
  flush();
  return items;
}

/** "8:11 PM" for one moment, "8:11 PM to 8:12 PM" for a span. Rows arrive newest first. */
export function timeSpan(newestIso: string, oldestIso: string, now: Date): string {
  const from = formatWhen(oldestIso, now);
  const to = formatWhen(newestIso, now);
  return from === to ? to : `${from} to ${to}`;
}

/** The heading and detail of a collapsed run of voice fragments. */
export function fragmentRunSummary(
  rows: readonly ActivityRow[],
  now: Date,
): { title: string; detail: string } {
  const newest = rows[0];
  const oldest = rows[rows.length - 1];
  if (!newest || !oldest) return { title: 'No voice fragments', detail: '' };
  return {
    title: `One voice recording, ${rows.length} fragments`,
    detail: `${newest.who}, ${newest.door}, ${timeSpan(newest.createdAt, oldest.createdAt, now)}`,
  };
}

/** Time from question to reply, or "Not recorded". */
export function formatLatency(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms) || ms < 0) return 'Not recorded';
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(1)} seconds`;
}

/** How many records Phil cited, or "Not recorded". Zero is a known zero: "None". */
export function formatRecordsRead(count: number | null): string {
  if (count === null || !Number.isFinite(count) || count < 0) return 'Not recorded';
  if (count === 0) return 'None';
  return count === 1 ? '1 record' : `${count} records`;
}
