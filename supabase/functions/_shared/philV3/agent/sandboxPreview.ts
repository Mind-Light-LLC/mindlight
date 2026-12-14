/**
 * Phil sandbox preview for staged governed actions (Edge / Deno runtime). T694.
 *
 * The SIMULATION step of the governed action protocol (proposal, simulation,
 * authority, consent, approval, execution, acknowledgement, reversal or
 * exception, receipt). When Phil stages an action for approval, the approver
 * should read what it would change, not approve a sentence on trust.
 *
 * PURE. No database client, no network, no write. It takes the turn's baseline
 * `WorldModelSnapshot` plus the staged `TaskActionV1`, maps the action onto a
 * world-model `ActionDescriptor` ONLY where a real effect descriptor exists,
 * runs the existing what-if primitive (`simulate`: fork, apply effects,
 * recompute rollups, diff) on a fork, and returns a bounded
 * `{ summary, changed[] }`. The baseline is never mutated.
 *
 * NEVER A GUESS. An action with no descriptor, malformed args, a snapshot that
 * does not hold the record, or effects that fail to apply all return null, and
 * the approval payload then says plainly that no preview is available.
 *
 * WHY THE DESCRIPTOR TABLE IS SMALL. The registry declares no effects for its
 * write capabilities, so each entry here is a reviewed mapping from a staged
 * target's args onto a field the world model actually holds. A capability whose
 * write lands on a column the snapshot does not model (program or campaign map
 * visibility today) is deliberately absent: a diff on an unmodeled field would
 * be an invented preview. Widening the table is a reviewed change.
 *
 * Gated by `PHIL_ACTION_PREVIEW_ENABLED` (default off; only '1' or 'true').
 * No `any`. No em dashes.
 */

import type { WorldModelSnapshot } from '../../world-model/domain/snapshot.ts';
import type { ActionDescriptor } from '../../world-model/state/effects.ts';
import type { CollectionDiff, SnapshotDiff } from '../../world-model/state/diff.ts';
import { summarizeDiff } from '../../world-model/state/diff.ts';
import { forkSnapshot } from '../../world-model/state/fork.ts';
import { recomputeRollups } from '../../world-model/state/rollups.ts';
import { simulate } from '../../world-model/state/simulate.ts';
import type { TaskActionV1 } from '../../lam/lamTaskActionTypes.ts';

/** The env flag that turns the preview on. Default off. */
export const PHIL_ACTION_PREVIEW_FLAG = 'PHIL_ACTION_PREVIEW_ENABLED';

// WAVE4-COMPAT: remove in W4-C1
export const PHIL_V3_ACTION_PREVIEW_FLAG = PHIL_ACTION_PREVIEW_FLAG;

/** Bounds so a large effect set can never blow up the staged work item payload. */
export const MAX_PREVIEW_CHANGED = 8;
export const MAX_PREVIEW_ENTRY = 120;
export const MAX_PREVIEW_SUMMARY = 240;

/** What the approver reads when there is no preview, instead of an empty diff. */
export const NO_PREVIEW_NOTE =
  'No preview is available for this action. Review the proposal itself before approving.';

/** The bounded preview of what a staged action would change. */
export type SandboxPreview = { summary: string; changed: string[] };

/** The payload the bridge attaches, plus the one line the inbox renders. */
export type PreviewAttachment = {
  draft:
    | { available: true; summary: string; changed: string[] }
    | {
        available: false;
        note: string;
      };
  line: string;
};

type EnvGetter = (key: string) => string | undefined;

function defaultEnv(key: string): string | undefined {
  try {
    return Deno.env.get(key);
  } catch {
    // No env permission reads as unset: the flag stays off.
    return undefined;
  }
}

/** True only for '1' or 'true' (case and whitespace insensitive). */
export function isActionPreviewEnabled(env: EnvGetter = defaultEnv): boolean {
  // WAVE4-COMPAT: remove PHIL_V3_ACTION_PREVIEW_ENABLED fallback in W4-C1
  const raw = (env(PHIL_ACTION_PREVIEW_FLAG) ?? env('PHIL_V3_ACTION_PREVIEW_ENABLED'))
    ?.trim()
    .toLowerCase();
  return raw === '1' || raw === 'true';
}

type DescriptorBuilder = (
  args: Record<string, unknown>,
  snapshot: WorldModelSnapshot,
) => ActionDescriptor | null;

/**
 * The reviewed staged-target -> effect descriptor table. Each builder returns
 * null when the args or the snapshot cannot support an exact descriptor.
 */
const DESCRIPTORS: Readonly<Record<string, DescriptorBuilder>> = {
  // Writes nonprofits.public_context_enabled, which the snapshot holds as
  // `organization.publicContextEnabled`.
  set_public_context_enabled: (args, snapshot) => {
    if (typeof args.enabled !== 'boolean' || snapshot.organization === null) return null;
    return {
      name: args.enabled
        ? 'Show organization on the Discovery Map'
        : 'Hide organization from the Discovery Map',
      effects: [
        {
          kind: 'update_scalar',
          field: 'organization',
          value: { publicContextEnabled: args.enabled },
        },
      ],
      createdAt: snapshot.generatedAt,
      sourceCapability: 'set_public_context_enabled',
    };
  },
};

/** The effect descriptor for a staged action, or null when none is known. Pure. */
export function describeStagedAction(
  action: TaskActionV1,
  snapshot: WorldModelSnapshot,
): ActionDescriptor | null {
  if (!Object.prototype.hasOwnProperty.call(DESCRIPTORS, action.target)) return null;
  return DESCRIPTORS[action.target](action.args ?? {}, snapshot);
}

function clip(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 3)}...`;
}

/** A value worth printing: booleans, numbers and null. Strings stay out of the preview. */
function printable(value: unknown): string | null {
  if (value === null) return 'null';
  if (typeof value === 'boolean' || typeof value === 'number') return String(value);
  return null;
}

function scalarEntries(
  label: string,
  fields: string[],
  before: Record<string, unknown> | null,
  after: Record<string, unknown> | null,
): string[] {
  return fields.map((field) => {
    const from = printable(before?.[field]);
    const to = printable(after?.[field]);
    return from !== null && to !== null
      ? `${label} ${field}: ${from} -> ${to}`
      : `${label} ${field} changes`;
  });
}

function collectionEntries(label: string, diff: CollectionDiff): string[] {
  return [
    ...diff.added.map((c) => `${label}: adds ${c.id}`),
    ...diff.removed.map((c) => `${label}: removes ${c.id}`),
    ...diff.modified.map((m) => `${label} ${m.id}: ${m.changedFields.join(', ')} change`),
  ];
}

/**
 * Bound a diff into a preview. The org scalar entries carry before and after
 * values when both are printable; collection entries name ids and fields only.
 * `before`/`after` organization and rollup values are optional so a caller with
 * only a diff still gets a bounded preview.
 */
export function previewFromDiff(
  name: string,
  diff: SnapshotDiff,
  values: {
    before?: WorldModelSnapshot;
    after?: WorldModelSnapshot;
  } = {},
): SandboxPreview {
  const asRecord = (v: unknown): Record<string, unknown> | null =>
    v !== null && typeof v === 'object' ? (v as Record<string, unknown>) : null;
  const all = [
    ...scalarEntries(
      'Organization',
      diff.organization.changedFields,
      asRecord(values.before?.organization),
      asRecord(values.after?.organization),
    ),
    ...scalarEntries(
      'Org rollup',
      diff.orgRollup.changedFields,
      asRecord(values.before?.orgRollup),
      asRecord(values.after?.orgRollup),
    ),
    ...collectionEntries('Programs', diff.programs),
    ...collectionEntries('Grants', diff.grants),
    ...collectionEntries('Grant applications', diff.grantApplications),
    ...collectionEntries('Opportunities', diff.opportunities),
    ...collectionEntries('Funders', diff.funders),
    ...collectionEntries('Campaigns', diff.campaigns),
    ...collectionEntries('Events', diff.events),
    ...collectionEntries('Donations', diff.donations),
    ...collectionEntries('Team members', diff.team),
  ].map((entry) => clip(entry, MAX_PREVIEW_ENTRY));
  const changed =
    all.length <= MAX_PREVIEW_CHANGED
      ? all
      : [
          ...all.slice(0, MAX_PREVIEW_CHANGED - 1),
          `and ${all.length - (MAX_PREVIEW_CHANGED - 1)} more changes`,
        ];
  const body =
    all.length === 0 ? 'no change, the record already reads this way' : summarizeDiff(diff);
  return { summary: clip(`${name}: ${body}`, MAX_PREVIEW_SUMMARY), changed };
}

/**
 * The sandbox preview of one staged action against the turn's baseline. Pure:
 * the baseline is forked, rollups are normalized on the fork (so a stale stored
 * rollup never reads as a change the action caused), and `simulate` runs on
 * that fork. Returns null when no exact descriptor exists or an effect fails.
 */
export function sandboxPreview(
  snapshot: WorldModelSnapshot,
  action: TaskActionV1,
): SandboxPreview | null {
  try {
    const descriptor = describeStagedAction(action, snapshot);
    if (descriptor === null) return null;
    const base = forkSnapshot(snapshot);
    recomputeRollups(base);
    const result = simulate(base, descriptor);
    if (!result.ok) return null;
    return previewFromDiff(descriptor.name, result.diff, { before: base, after: result.snapshot });
  } catch {
    // A preview must never break staging; no preview is the honest answer.
    return null;
  }
}

/**
 * What the bridge attaches for one staged action. Null when the flag is off,
 * so the row stays exactly what it was. With the flag on, either the preview or
 * a plain statement that none is available, never an empty or invented diff.
 */
export function previewAttachment(
  action: TaskActionV1,
  snapshot: WorldModelSnapshot | null | undefined,
  env: EnvGetter = defaultEnv,
): PreviewAttachment | null {
  if (!isActionPreviewEnabled(env)) return null;
  const preview = snapshot ? sandboxPreview(snapshot, action) : null;
  if (preview === null) {
    return {
      draft: { available: false, note: NO_PREVIEW_NOTE },
      line: `Preview: ${NO_PREVIEW_NOTE}`,
    };
  }
  const detail = preview.changed.length > 0 ? ` (${preview.changed.join('; ')})` : '';
  return {
    draft: { available: true, summary: preview.summary, changed: preview.changed },
    line: clip(`Preview: ${preview.summary}${detail}`, MAX_PREVIEW_SUMMARY + 60),
  };
}
