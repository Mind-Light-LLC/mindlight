import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { creatorSheetStyle, CREATOR_SHEET_WIDTH } from './creatorSheet';

/**
 * The parity claim, asserted rather than described.
 *
 * Every workspace creates records through a sheet, and until 2026-08-20 there
 * were two different answers to how wide that sheet is: `min(880px, 100vw)` in
 * `BlueprintSheet` and `min(1040px, 100vw)` in the Events composer. Nothing
 * held them together, so they drifted into visibly different objects opened by
 * the same gesture, and both carried the same non-cap bug.
 *
 * A comment saying "these must match" cannot fail a build. These can.
 */

const repoRoot = resolve(__dirname, '../../../..');
const read = (p: string): string => readFileSync(resolve(repoRoot, p), 'utf8');

const BLUEPRINT_SHEET = 'src/features/creation-studio/BlueprintSheet.tsx';
const EVENT_COMPOSER = 'src/features/events/event-creator/index.tsx';

describe('creatorSheetStyle', () => {
  it('caps by viewport share first, so a workspace stays visible behind the sheet', () => {
    // The leading arm is what makes this a real cap. `min(<px>, 100vw)` reads
    // like one and is not: on a window at or under the pixel arm it resolves to
    // the whole window. Measured on the real components before this shipped,
    // the Events composer took 100.2% of a 1024px window.
    expect(CREATOR_SHEET_WIDTH).toBe('clamp(640px, 72vw, 1120px)');
    expect(CREATOR_SHEET_WIDTH).not.toContain('100vw');
  });

  it('is a full-width bottom sheet on a phone, where a side sheet has nowhere to go', () => {
    expect(creatorSheetStyle(true)).toEqual({ width: '100%', maxHeight: '92vh' });
  });

  it('carries maxHeight in the narrow arm, so no caller has to write its own', () => {
    // Returning the whole style rather than just the width is the point: a sheet
    // that took the width from here and wrote its own maxHeight would be back to
    // two answers again.
    expect(creatorSheetStyle(false)).toEqual({ width: CREATOR_SHEET_WIDTH });
  });
});

describe('every creation sheet is the same width', () => {
  it.each([
    ['the Blueprint sheet (Programs, Campaigns, Volunteers)', BLUEPRINT_SHEET],
    ['the Events composer', EVENT_COMPOSER],
  ])('%s sizes itself through creatorSheetStyle', (_label, path) => {
    const source = read(path);
    expect(source).toContain('creatorSheetStyle');
    // A literal width here is the drift this file exists to prevent.
    expect(source).not.toMatch(/width: 'min\(\d+px/);
    expect(source).not.toMatch(/width: 'clamp\(/);
  });
});

describe('the creation surface reads the scene', () => {
  it.each([
    ['src/features/creation-studio/BlueprintSheet.tsx'],
    ['src/features/creation-studio/controls/controlStyles.ts'],
    ['src/features/programs/blueprint/ProgramComposer.tsx'],
    ['src/features/campaigns/blueprint/CampaignComposer.tsx'],
    ['src/features/volunteers/blueprint/composerStyles.ts'],
  ])('%s names no frozen ink', (path) => {
    // `colors.textPrimary` resolves through palette.ts to the string `#1a1a1a`.
    // A TypeScript constant cannot know which scene is showing, and on the
    // evening ground that put the "New program" title at 1.02:1 against the
    // sheet behind it. Measured, not estimated. The workspace `accent` is a
    // separate thing: it arrives as a prop, because it belongs to the workspace
    // the sheet was opened from.
    const code = read(path)
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*$/gm, '');
    expect(code).not.toMatch(/colors\.(textPrimary|textSecondary|textTertiary|overlay10|error)/);
  });
});
