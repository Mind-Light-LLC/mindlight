/**
 * Stage-time read of the CURRENT value a staged edit would replace.
 *
 * The one I/O step behind the "from -> to" approval card. When Phil stages an
 * edit to an existing record, `withStagedFrom` reads the record's current value
 * and stores it on the staged args under `__from`, so the card can show what the
 * edit replaces and the handler can refuse a stale approval.
 *
 * WHAT TO READ comes from the tool's declaration (`change.current` in its area
 * file under `lam/tools/`): table, the arg holding the record id, and the
 * column behind each edited arg key.
 *
 * TENANT SCOPE. Every read is constrained by `ctx.nonprofitId`, which the turn
 * has already verified from the session (never from model output). A record of
 * another organization reads as "not found", which is a failed read: the card
 * then shows the new value only and says the current value could not be read.
 *
 * READ ONLY, FAIL SOFT. This module never writes and never throws. Any error, a
 * missing row or a missing org id becomes `{ read: 'failed' }`. A `__from`
 * supplied by the model is always dropped first, so the "from" is only ever what
 * this module read.
 *
 * No `any`, no em dashes.
 */

import type { CapabilityContext } from '../../world-model/registry/types.ts';
import { getToolDecl } from '../../lam/tools/mod.ts';
import type { PhilToolCurrentRead } from '../../lam/tools/types.ts';
import {
  CHANGE_FROM_KEY,
  withoutStagedFrom,
  type ChangeScalar,
  type StagedFrom,
} from '../../world-model/registry/staleCheck.ts';

type CurrentValues = Record<string, ChangeScalar>;

function asScalar(value: unknown): ChangeScalar | undefined {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  return undefined;
}

/**
 * Read the declared columns of one row, constrained to the caller's org. With
 * `idArg` null the row IS the caller's org (`id = ctx.nonprofitId`); otherwise
 * the id comes from that arg and the read also requires `nonprofit_id` to match.
 * Returns the values keyed by the tool's own arg keys, or null on any miss.
 */
async function readDeclared(
  read: PhilToolCurrentRead,
  args: Record<string, unknown>,
  ctx: CapabilityContext,
): Promise<CurrentValues | null> {
  const nonprofitId = ctx.nonprofitId;
  if (!nonprofitId) return null;
  const rawId = read.idArg === null ? nonprofitId : args[read.idArg];
  const id = typeof rawId === 'string' ? rawId.trim() : '';
  if (!id) return null;
  const entries = Object.entries(read.columns);
  if (entries.length === 0) return null;
  const select = [...new Set(entries.map(([, column]) => column))].join(', ');
  let query = ctx.db.from(read.table).select(select).eq('id', id);
  if (read.idArg !== null) query = query.eq('nonprofit_id', nonprofitId);
  const { data, error } = await query;
  if (error || !Array.isArray(data) || data.length !== 1) return null;
  const row = data[0] as unknown as Record<string, unknown>;
  const values: CurrentValues = {};
  for (const [argKey, column] of entries) {
    const value = asScalar(row[column]);
    if (value === undefined) return null;
    values[argKey] = value;
  }
  return values;
}

/** True when this capability declares a current-value read (an edit tool). */
export function hasCurrentValueReader(capabilityName: string): boolean {
  return getToolDecl(capabilityName)?.change?.current !== undefined;
}

/**
 * Read the current values for a staged edit. Null when the capability is not an
 * edit tool; `{ read: 'failed' }` on any failure. Never throws.
 */
export async function readCurrentValues(
  capabilityName: string,
  args: Record<string, unknown>,
  ctx: CapabilityContext,
): Promise<StagedFrom | null> {
  if (!hasCurrentValueReader(capabilityName)) return null;
  if (!ctx.nonprofitId) return { read: 'failed' };
  try {
    const read = getToolDecl(capabilityName)?.change?.current;
    const values = read ? await readDeclared(read, args, ctx) : null;
    return values ? { read: 'ok', values } : { read: 'failed' };
  } catch {
    return { read: 'failed' };
  }
}

/**
 * The staged args with `__from` set from a fresh read (edit tools only). Any
 * `__from` in the incoming args is dropped first, so the model can never supply
 * its own "from". Non-edit capabilities get their args back without `__from`.
 */
export async function withStagedFrom(
  capabilityName: string,
  args: Record<string, unknown>,
  ctx: CapabilityContext,
): Promise<Record<string, unknown>> {
  const clean = withoutStagedFrom(args);
  const from = await readCurrentValues(capabilityName, clean, ctx);
  return from ? { ...clean, [CHANGE_FROM_KEY]: from } : clean;
}
