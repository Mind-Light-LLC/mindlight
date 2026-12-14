/**
 * Projections of the platform surface registry (Edge / Deno runtime).
 *
 * Track A4: the consumers that each used to hand-maintain their own key set now
 * derive from one record. Every projection filters on `visible`, so the atlas
 * contract ("never point a user at a window that is not on their screen") is
 * enforced by data instead of by remembering to omit a line.
 *
 * Pure functions over frozen data. No I/O. No `any`.
 */

import type { PlatformSurface } from './surfaceTypes.ts';
import { listChildSurfaces, listTopLevelSurfaces, PLATFORM_SURFACES } from './surfaceRegistry.ts';

/** The atlas shape: the label and honest line for one window. */
export interface AtlasProjectionEntry {
  readonly label: string;
  readonly line: string;
}

/** True for a surface a user can actually be standing in. */
function isWindowSurface(entry: PlatformSurface): boolean {
  return entry.visible && entry.isWindow !== false;
}

/**
 * The visible-window map, keyed by mode key. Replaces the hand-written
 * `WORKSPACE_ATLAS` literal with the same shape and the same guarantees.
 */
export function buildAtlasProjection(): Readonly<Record<string, AtlasProjectionEntry>> {
  const out: Record<string, AtlasProjectionEntry> = {};
  for (const entry of listTopLevelSurfaces()) {
    if (!isWindowSurface(entry)) continue;
    out[entry.id] = { label: entry.label, line: entry.line };
  }
  return Object.freeze(out);
}

/** Visible window mode keys, in registry order. */
export function listWindowKeys(): readonly string[] {
  return listTopLevelSurfaces()
    .filter(isWindowSurface)
    .map((entry) => entry.id);
}

/**
 * One window's guide block: its own line, then its visible sub-surfaces, then
 * the honest note about what Phil may change there.
 *
 * Sub-surfaces are named but NOT described one by one. Eighty surfaces of prose
 * would sit in the cached system prefix on every turn for a question most turns
 * never ask; the names alone are enough for the model to say "that lives under
 * Finance, in Spending", and the full line is available on demand.
 */
function buildWindowBlock(window: PlatformSurface): string {
  const children = listChildSurfaces(window.id).filter((entry) => entry.visible);
  const parts = [`- ${window.label}: ${window.line}`];

  // A sub-tab of the window itself (`grants:library`) is a section of the
  // window. A third segment (`grants:application:draft`) is a stage INSIDE one
  // record's own workspace, which is a different place entirely: flattening the
  // two into one list would have Phil telling users to open "Submit and Export"
  // from the grants board, where no such tab exists.
  const sections = children.filter((entry) => !(entry.subTab ?? '').includes(':'));
  const nested = children.filter((entry) => (entry.subTab ?? '').includes(':'));

  if (sections.length > 0) {
    parts.push(`  Sections: ${sections.map((entry) => entry.label).join(', ')}.`);
  }
  if (nested.length > 0) {
    const scope = (nested[0].subTab ?? '').split(':')[0];
    parts.push(`  Inside one ${scope}: ${nested.map((entry) => entry.label).join(', ')}.`);
  }

  const changeable = [...children, window]
    .flatMap((entry) => entry.writes)
    .filter((write) => write.level !== 'none');
  if (changeable.length === 0) {
    parts.push(
      '  Phil can read this window and point you to it, and cannot change anything in it.',
    );
  }

  return parts.join('\n');
}

/**
 * The static product-geography guide. Identical on every turn, so the cached
 * system prefix is never invalidated by it.
 */
export function buildSurfaceGuide(): string {
  const blocks = listTopLevelSurfaces().filter(isWindowSurface).map(buildWindowBlock);
  return (
    'WORKSPACE GUIDE (the dashboard windows this product has today, and their sections). ' +
    'These are product navigation facts, not organization data: state them plainly without ' +
    'citation markers. When the user asks where to find or do something in the product, ' +
    'point them to the matching window and section by name from this list only; if nothing ' +
    'fits, say the product does not have that surface today rather than inventing one.\n' +
    blocks.join('\n')
  );
}

/**
 * The refusal lookup: every action Phil may NOT take, with the sentence to say
 * instead. Consumed at the point of refusal (a plan step or staged action that
 * names a level-'none' action), not in the standing prompt.
 */
export function buildRefusalIndex(): Readonly<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const entry of PLATFORM_SURFACES) {
    for (const write of entry.writes) {
      if (write.level === 'none' && write.reason) out[write.action] = write.reason;
    }
  }
  return Object.freeze(out);
}

/**
 * The limits directive for the window the user is CURRENTLY in: what Phil may
 * change here, and what it may not.
 *
 * Track A7, scoped deliberately. The standing workspace guide states the
 * general contract for all twelve windows; repeating every refusal sentence
 * there would put a paragraph most turns never need into the cached prefix on
 * every turn. This fires only when a page context is threaded, and describes
 * only that window, so a user standing in Settings gets the specific answer and
 * everyone else pays nothing.
 *
 * Returns '' for an unknown surface or a window with nothing to say, keeping
 * the byte-identical-degrade contract the page-context directive already holds.
 */
export function buildSurfaceLimitsDirective(surfaceId: string): string {
  const window = PLATFORM_SURFACES.find((entry) => entry.id === surfaceId);
  if (!window || !window.visible) return '';

  const scope = [window, ...listChildSurfaces(window.id).filter((entry) => entry.visible)];
  const changeable = scope.filter((entry) => entry.writes.some((w) => w.level !== 'none'));
  // A surface belongs in the blanket refusal ONLY when NOTHING on it is
  // changeable. A surface with a mix is not "off limits"; one action on it is,
  // and that action is named on its own below.
  //
  // This used to be `writes.some(level === 'none')`, which put a mixed surface
  // in BOTH lists and produced a directive that contradicted itself in
  // consecutive sentences. Measured on the registry 2026-09-05, that was
  // `donors:directory` (Directory) and `financials:spending` (Spending), so the
  // Donors and Finance windows both told the model, in one breath, "you may
  // propose changes in Directory" and "You cannot make changes in Directory".
  // Two of the four windows the workspace chat dock mounts on, on every turn
  // sent from them, with the model left to pick a side.
  const fullyRefused = scope.filter(
    (entry) => entry.writes.length > 0 && entry.writes.every((w) => w.level === 'none'),
  );
  // The specific actions Phil may not take on a surface it CAN otherwise use.
  // Each carries a `reason` already written for a person, which is a better
  // instruction than a surface name because it says what the user should do
  // instead.
  const refusedActions = scope
    .filter((entry) => entry.writes.some((w) => w.level !== 'none'))
    .flatMap((entry) => entry.writes.filter((w) => w.level === 'none'))
    .map((write) => write.reason)
    .filter((reason): reason is string => typeof reason === 'string' && reason.length > 0);

  const sentences: string[] = [];

  if (changeable.length > 0) {
    const named = changeable
      .map((entry) => (entry.subTab === null ? entry.label : `${entry.label}`))
      .join(', ');
    sentences.push(
      `In the ${window.label} window you may propose changes in: ${named}. Every one of ` +
        'them is staged for a person to approve, never committed by you.',
    );
  }

  if (fullyRefused.length > 0) {
    const named = fullyRefused.map((entry) => entry.label).join(', ');
    sentences.push(
      `You cannot make changes in ${named}. If the user asks you to, say plainly that this ` +
        'is theirs to change, name the section they need, and stop there. Do not offer to ' +
        'do it, and do not stage an action for it.',
    );
  }

  if (refusedActions.length > 0) {
    sentences.push(
      `Some single actions here are still not yours to take: ${refusedActions.join(' ')} ` +
        'Say so plainly if asked, and do not stage an action for one of them.',
    );
  }

  if (changeable.length === 0 && fullyRefused.length === 0) {
    sentences.push(
      `The ${window.label} window is read-only for you: answer from it and point the user ` +
        'at it, and do not offer to change anything in it.',
    );
  }

  return sentences.join(' ');
}
