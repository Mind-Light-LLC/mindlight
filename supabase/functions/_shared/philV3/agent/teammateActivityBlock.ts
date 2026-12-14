/**
 * The deterministic `activity` block for `get_teammate_activity` (Phil thread
 * 5). Built from the capability's data, never written by the model: the model
 * writes only the prose around it. The block shape is T8's contract
 * (`blocksActivity.io.ts`), rendered by T19's `PhilActivityBlock.tsx`.
 *
 * Every block passes `validateActivityBlock`, so it is bounded exactly as an
 * incoming one would be, and a result with no person or no entry yields no
 * block: an empty card would read as "they did nothing", which the data never
 * said. Carrying it into the turn (the collector hook) is T24's wiring.
 *
 * Pure. No `any`. No em dashes.
 */

import type { CapabilityResult } from '../../world-model/registry/types.ts';
import {
  TEAMMATE_ACTIVITY_ROW_CAP,
  TEAMMATE_ACTIVITY_TOOL_NAME,
} from '../../world-model/registry/teammateActivityCapabilities.ts';
import type { TeammateActivityEntry } from '../../world-model/registry/teammateActivityProjection.ts';
import { validateActivityBlock } from '../blocksActivity.io.ts';
import type { PhilV3ActivityBlock, PhilV3ActivityItem } from '../envelope.ts';

/** Footnote under every teammate block: where it came from, and what is never kept. */
export const TEAMMATE_ACTIVITY_FOOTNOTE =
  'From the audit log. Long edits keep word counts only, never the text.';

/** The `ok` data the capability returns, read defensively. */
interface ActivityData {
  person: { name: string; role?: string; profileId?: string };
  span?: { label: string; since?: string; until?: string };
  items: TeammateActivityEntry[];
  truncated: boolean;
}

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function str(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

/** The capability's `ok` data, or null for any other status. */
export function readTeammateActivityData(data: unknown): ActivityData | null {
  const raw = record(data);
  if (!raw || raw.status !== 'ok') return null;
  const person = record(raw.person);
  const name = str(person?.name);
  if (!person || !name) return null;
  const span = record(raw.span);
  const label = str(span?.label);
  return {
    person: { name, role: str(person.role), profileId: str(person.profileId) },
    span: span && label ? { label, since: str(span.since), until: str(span.until) } : undefined,
    items: Array.isArray(raw.items) ? (raw.items as TeammateActivityEntry[]) : [],
    truncated: raw.truncated === true,
  };
}

function itemOf(entry: TeammateActivityEntry): PhilV3ActivityItem {
  const item: PhilV3ActivityItem = {
    at: entry.at,
    verb: entry.verb,
    object: entry.object,
    by: entry.byPhil ? 'phil' : 'person',
  };
  if (entry.workspace) item.workspace = entry.workspace;
  if (entry.note) item.note = entry.note;
  if (entry.record) item.record = { ...entry.record };
  return item;
}

/** Build and validate the block from the capability's `ok` data. Null when there is nothing to show. */
export function buildTeammateActivityBlock(data: unknown): PhilV3ActivityBlock | null {
  const activity = readTeammateActivityData(data);
  if (!activity || activity.items.length === 0) return null;
  const person = { ...activity.person };
  if (!person.role) delete person.role;
  if (!person.profileId) delete person.profileId;
  const block: PhilV3ActivityBlock = {
    kind: 'activity',
    person,
    items: activity.items.map(itemOf),
    footnote: activity.truncated
      ? `Showing the latest ${TEAMMATE_ACTIVITY_ROW_CAP} changes. ${TEAMMATE_ACTIVITY_FOOTNOTE}`
      : TEAMMATE_ACTIVITY_FOOTNOTE,
    citations: [{ kind: 'aggregate', read: TEAMMATE_ACTIVITY_TOOL_NAME }],
  };
  if (activity.span) {
    const span = { ...activity.span };
    if (!span.since) delete span.since;
    if (!span.until) delete span.until;
    block.span = span;
  }
  return validateActivityBlock(block);
}

/** The block for one capability result: only a successful `ok` answer has one. */
export function teammateActivityBlockFromResult(
  result: CapabilityResult,
): PhilV3ActivityBlock | null {
  return result.ok ? buildTeammateActivityBlock(result.data) : null;
}

/**
 * Bounded facts for the model, one line per entry, so the prose agrees with
 * the block. For a non-ok status it is the message to pass on as written.
 */
export function teammateActivityModelText(data: unknown): string {
  const raw = record(data);
  const message = str(raw?.message);
  const activity = readTeammateActivityData(data);
  if (!activity) return message ?? 'No activity could be read.';
  if (activity.items.length === 0)
    return message ?? `No recorded changes by ${activity.person.name}.`;
  const lines = activity.items.map((entry) => {
    const by = entry.byPhil ? ' (Phil, for them)' : '';
    const note = entry.note ? ` ${entry.note}` : '';
    return `- ${entry.at}: ${entry.verb} ${entry.object}${by}.${note}`;
  });
  const head = `${activity.person.name}, ${activity.span?.label ?? 'recent activity'} (UTC), ${activity.items.length} changes${activity.truncated ? ', latest only' : ''}:`;
  return [head, ...lines].join('\n');
}
