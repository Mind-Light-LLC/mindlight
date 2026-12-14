import { describe, expect, it } from 'vitest';
import type { PackCardIconId } from './packModel';
import { PACK_CARD_ICONS, packCardIcon } from './packIcons';

const ALL_IDS: readonly PackCardIconId[] = [
  'hourglass',
  'calendar-days',
  'trending-up',
  'clock',
  'users',
  'user-plus',
  'list-checks',
  'wallet',
  'landmark',
  'clipboard-list',
  'package',
  'truck',
  'heart-handshake',
  'book-open',
  'layout-grid',
];

describe('packIcons', () => {
  it('resolves every PackCardIconId to a valid icon component', () => {
    for (const id of ALL_IDS) {
      expect(PACK_CARD_ICONS[id]).toBeDefined();
      expect(packCardIcon(id)).toBe(PACK_CARD_ICONS[id]);
    }
  });
});
