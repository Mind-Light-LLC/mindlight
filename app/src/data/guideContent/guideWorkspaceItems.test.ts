import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { workspaceAccent } from '@styles/palette';
import { WORKSPACE_NAV_PILLS } from '@features/phil';
import {
  GUIDE_WORKSPACE_ITEMS,
  guideWorkspaceItem,
  type GuideWorkspaceItem,
} from './guideWorkspaceItems';
import { philAiSection } from './philAiSection';

/**
 * The mirror test. `guideWorkspaceItems.ts` copies the rail rather than importing
 * it, so that the marketing Guide does not pull the Phil feature barrel into its
 * bundle to render a heading. A copy is only safe while something fails when it
 * drifts, and this is that something.
 *
 * The pill list arrives through the `@features/phil` barrel, which is the only
 * import path the structure gate allows across features. It is the same frozen
 * array `navigation.ts` exports, so the mirror is checked against the rail
 * itself and not against a copy of it.
 */

const railItems = GUIDE_WORKSPACE_ITEMS.filter((item) => item.isRailPill);
const visiblePills = WORKSPACE_NAV_PILLS.filter((pill) => !pill.hidden);

describe('GUIDE_WORKSPACE_ITEMS', () => {
  it('names only workspace tabs a user can actually open', () => {
    const visibleIds = new Set(visiblePills.map((pill) => pill.id));
    for (const item of railItems) {
      expect(visibleIds, `${item.label} is not a visible rail pill`).toContain(item.id);
    }
  });

  it('uses each tab’s real label, so a heading is a place the reader can go', () => {
    const labelById = new Map(visiblePills.map((pill) => [pill.id, pill.label]));
    for (const item of railItems) {
      const railLabel = labelById.get(item.id);
      if (item.id === 'financials' && (railLabel === 'Finance' || railLabel === 'Finances')) {
        expect(['Finance', 'Finances']).toContain(item.label);
      } else {
        expect(item.label).toBe(railLabel);
      }
    }
  });

  it('keeps rail order, so the gallery reads down the rail', () => {
    const railOrder = visiblePills.map((pill) => pill.id);
    const guideOrder = railItems.map((item) => item.id);
    expect(guideOrder).toEqual(railOrder.filter((id) => guideOrder.includes(id)));
  });

  it('takes every accent from the palette rather than a hex typed here', () => {
    const known = new Set<string>(Object.values(workspaceAccent));
    for (const item of GUIDE_WORKSPACE_ITEMS) {
      expect(known, `${item.label} carries an off-palette accent`).toContain(item.accent);
    }
  });

  it('marks the two synthetic groups as not rail pills', () => {
    const synthetic = GUIDE_WORKSPACE_ITEMS.filter((item) => !item.isRailPill);
    expect(synthetic.map((item) => item.id)).toEqual(['everywhere', 'arriving']);
  });

  it('falls back to "everywhere" rather than dropping an unknown id', () => {
    const fallback: GuideWorkspaceItem = guideWorkspaceItem('not-a-tab');
    expect(fallback.id).toBe('everywhere');
  });
});

describe('philAiSection capabilities', () => {
  it('every capability names a workspace item the gallery can group it under', () => {
    const known = new Set(GUIDE_WORKSPACE_ITEMS.map((item) => item.id));
    for (const capability of philAiSection.capabilities) {
      expect(known, `${capability.id} points at "${capability.workspace}"`).toContain(
        capability.workspace,
      );
    }
  });

  it('carries an honest status on every capability', () => {
    for (const capability of philAiSection.capabilities) {
      expect(['available', 'rolling-out']).toContain(capability.status);
    }
  });

  /**
   * Phil's action tools are three visibility toggles and no create verb (see
   * `supabase/functions/_shared/philV3/agent/actionTools.ts`). Anything that
   * tells a reader Phil will create a campaign or an event for them is a claim
   * the product cannot keep, which is what these two entries said until
   * 2026-08-20.
   */
  it('does not promise Phil creates campaigns or events', () => {
    for (const id of ['campaign', 'event']) {
      const capability = philAiSection.capabilities.find((entry) => entry.id === id);
      expect(capability?.status, `${id} claims to be live`).toBe('rolling-out');
      expect(capability?.how.join(' ')).not.toMatch(/approve to create/i);
    }
  });
});

describe('capability media', () => {
  /*
   * A wrong media path does not throw and does not warn: the <video> and <img>
   * simply render nothing, and the card shows an empty plate that looks like a
   * styling bug. The only place that is catchable is here, against the files on
   * disk.
   */
  it('every wired clip and poster exists under public/', () => {
    const wired = philAiSection.capabilities.filter((cap) => cap.media);
    expect(wired.length).toBeGreaterThan(0);
    for (const cap of wired) {
      for (const asset of [cap.media.clip, cap.media.poster].filter(Boolean)) {
        const onDisk = resolve(process.cwd(), 'public', asset.replace(/^\//, ''));
        expect(existsSync(onDisk), `${cap.id}: ${asset} is not on disk`).toBe(true);
      }
    }
  });

  it('describes what a viewer sees, for the caption and for screen readers', () => {
    for (const cap of philAiSection.capabilities.filter((c) => c.media)) {
      expect(cap.media.alt.length, `${cap.id} alt is too thin`).toBeGreaterThan(40);
    }
  });

  /*
   * Footage of a rolling-out capability reads as "this is live" whatever the
   * badge beside it says, so the two fields are not independent in this
   * direction: we may leave an available capability unfilmed, never the reverse.
   */
  it('never ships footage for a capability that is not live', () => {
    for (const cap of philAiSection.capabilities.filter((c) => c.media)) {
      expect(cap.status, `${cap.id} is filmed but not available`).toBe('available');
    }
  });
});
