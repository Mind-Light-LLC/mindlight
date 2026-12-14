import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { WidgetViewMark } from '@lib/widgetDescriptorV1';
import { WORKSPACE_COLOR_OPTIONS, WORKSPACE_ICON_OPTIONS } from '@lib/workspaceVisualIdentity';
import { MADE_BY_MIND_LIGHT_PACKS } from './madeByMindLightPacks';
import { SAMPLE_DATA_MUST_NOT_APPEAR_IN_A_PACK, STORE_PACK_FIXTURES } from './storePackFixtures';

const VALID_ICONS = new Set(WORKSPACE_ICON_OPTIONS.map((i) => i.id));
const VALID_COLORS = new Set(WORKSPACE_COLOR_OPTIONS.map((c) => c.id));

const SHAPE_PREFIX_BY_MARK: Readonly<Record<WidgetViewMark, string>> = {
  table: 'Table',
  bars: 'Bars',
  area: 'Area',
  meters: 'Meters',
  funnel: 'Funnel',
  sankey: 'Sankey',
  rings: 'Rings',
  gantt: 'Timeline',
  battery: 'Battery',
};

describe('MADE_BY_MIND_LIGHT_PACKS and pack invariants', () => {
  it('ships the five Mind Light packs in board order', () => {
    expect(MADE_BY_MIND_LIGHT_PACKS.map((pack) => pack.id)).toEqual([
      'food-pantry',
      'case-management',
      'housing-support',
      'youth-arts',
      'community-clinic',
    ]);
  });

  it('validates iconId, colorId, card reads, shapes, sizes, and choice fields on every pack', () => {
    for (const pack of STORE_PACK_FIXTURES) {
      expect(VALID_ICONS.has(pack.iconId)).toBe(true);
      expect(VALID_COLORS.has(pack.colorId)).toBe(true);

      const listKeys = new Set(pack.lists.map((l) => l.key));
      for (const card of pack.cards) {
        if (card.reads.kind === 'list') {
          expect(listKeys.has(card.reads.listKey)).toBe(true);
        }
        expect(card.shape.startsWith(SHAPE_PREFIX_BY_MARK[card.mark])).toBe(true);
        expect(card.size.colSpan).toBeGreaterThanOrEqual(1);
        expect(card.size.colSpan).toBeLessThanOrEqual(4);
        expect(card.size.rowSpan).toBeGreaterThanOrEqual(1);
      }

      for (const packList of pack.lists) {
        for (const packField of packList.fields) {
          if (packField.type === 'choice') {
            expect(packField.choices && packField.choices.length > 0).toBe(true);
          }
        }
      }
    }
  });

  it('never leaks sample workspace records or banned punctuation into any pack', () => {
    for (const pack of STORE_PACK_FIXTURES) {
      const serialized = JSON.stringify(pack);
      for (const forbidden of SAMPLE_DATA_MUST_NOT_APPEAR_IN_A_PACK) {
        expect(serialized).not.toContain(forbidden);
      }
      expect(serialized).not.toMatch(/[\u2013\u2014]/);
      expect(serialized).not.toContain('undefined');
      expect(pack.name).not.toMatch(/[a-z]_[a-z]/);
      expect(pack.blurb).not.toMatch(/[a-z]_[a-z]/);
    }
  });

  it('never imports storePackFixtures from production store modules', () => {
    const prodFiles = [
      'madeByMindLightPacks.ts',
      'useSharedPacks.ts',
      'StartFromOnePane.tsx',
      'index.ts',
    ];
    for (const file of prodFiles) {
      const source = readFileSync(
        resolve(process.cwd(), 'src/features/dashboard/v8-rail/genesis/store', file),
        'utf8',
      );
      expect(source).not.toContain('storePackFixtures');
    }
  });
});
