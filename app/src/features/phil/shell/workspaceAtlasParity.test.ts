import { describe, expect, it } from 'vitest';
import { PHIL_WORKSPACE_WINDOWS } from '../runtime/philManifest.generated';
import { NAV_ITEMS } from './navigation';

/**
 * Workspace-atlas drift gate (spatial program Wave 4a).
 *
 * The edge WORKSPACE_ATLAS (Phil's map of the product) MUST track nav
 * visibility: a config-hidden tab must never be described or navigable, and a
 * visible workspace must be describable. The navigate-key mirror already went
 * stale within hours of a nav flip once (events / volunteers, 2026-07-13); this
 * test makes the SAME drift a coverage failure instead of a discovery.
 *
 * REWIRED 2026-07-28 (Planning Agent program, Track A3). This test used to read
 * the edge module AS TEXT and regex out its object keys, because the atlas was
 * a hand-written literal and a cross-runtime import is disallowed. The atlas is
 * now a projection of the platform surface registry, so there is no literal to
 * scrape and the extractor silently returned zero keys. The generated client
 * mirror (`npm run phil:manifest`) carries the same list as real data, which is
 * both a proper import and no longer format-fragile.
 */

/**
 * Visible nav ids that DELIBERATELY have no atlas entry. Keep this list
 * shrinking, never quietly growing: every entry is a window Phil cannot
 * describe or route to, with the reason pinned here.
 * - platform-admin: internal operator surface, not a nonprofit workspace.
 *
 * `discovery-map` came OFF this list on 2026-07-28: the Giving Map was
 * reconnected to the nav on 2026-07-23 and the atlas follow-up this comment
 * tracked is now done, so Phil can describe and route to it.
 */
// `campaigns` came ON this list on 2026-10-27: the workspace reshape put the
// Campaigns pill back under More (founder answer), and its atlas entry (the
// edge surface registry's `navigable` flag plus `npm run phil:manifest`) is
// owed to the Campaigns tab cell of the same reshape. Take it off there.
const DELIBERATELY_UNMAPPED: readonly string[] = ['platform-admin', 'campaigns'];

function atlasKeys(): string[] {
  return [...PHIL_WORKSPACE_WINDOWS];
}

describe('workspace atlas parity (edge mirror drift gate)', () => {
  const keys = atlasKeys();

  it('extracts a plausible atlas (sanity floor)', () => {
    expect(keys.length).toBeGreaterThanOrEqual(8);
    expect(keys).toContain('home');
    expect(keys).toContain('phil');
    expect(keys).toContain('grants');
  });

  it('every VISIBLE workspace is mapped (or pinned as deliberately unmapped)', () => {
    const visible = NAV_ITEMS.filter((item) => !item.hidden).map((item) => item.id);
    const unmapped = visible.filter(
      (id) => !keys.includes(id) && !DELIBERATELY_UNMAPPED.includes(id),
    );
    expect(
      unmapped,
      `visible workspaces missing from WORKSPACE_ATLAS: ${unmapped.join(', ')}`,
    ).toEqual([]);
  });

  it('no HIDDEN tab is mapped (Phil must not describe or route to invisible windows)', () => {
    const hidden = NAV_ITEMS.filter((item) => item.hidden === true).map((item) => item.id);
    const leaked = hidden.filter((id) => keys.includes(id));
    expect(leaked, `hidden tabs present in WORKSPACE_ATLAS: ${leaked.join(', ')}`).toEqual([]);
  });
});
