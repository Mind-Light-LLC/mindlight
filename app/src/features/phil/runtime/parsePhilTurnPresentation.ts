import type { PhilTurnPresentation } from '../types';

const MAX_ITEMS = 12;
const MAX_ITEM_LEN = 240;

function clampStrings(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: string[] = [];
  for (const x of raw) {
    if (typeof x !== 'string') continue;
    const t = x.trim();
    if (!t) continue;
    out.push(t.slice(0, MAX_ITEM_LEN));
    if (out.length >= MAX_ITEMS) break;
  }
  return out.length ? out : undefined;
}

/** Parses optional tactical `presentation` blobs from API/envelope JSON (defense in depth). */
export function parsePhilTurnPresentation(raw: unknown): PhilTurnPresentation | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const deliverables = clampStrings(o.deliverables);
  const actionHints = clampStrings(o.actionHints);
  if (!deliverables?.length && !actionHints?.length) return null;
  return { deliverables, actionHints };
}
