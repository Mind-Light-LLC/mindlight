import { describe, expect, it } from 'vitest';
import { DISCIPLINE_FOCUS_BUNDLES } from './disciplineFocusCallouts';
import type { AudienceRoleKey } from './positionPersonasData';

const ALL_ROLES: ReadonlyArray<AudienceRoleKey> = [
  'staff',
  'board',
  'foundations',
  'corporate',
  'donors_volunteers',
  'beneficiaries',
];

describe('DISCIPLINE_FOCUS_BUNDLES', () => {
  it('defines a unified color theme and staggered laptop + phone callouts for all six disciplines', () => {
    for (const role of ALL_ROLES) {
      const bundle = DISCIPLINE_FOCUS_BUNDLES[role];
      expect(bundle.theme.accentHex).toMatch(/^#[0-9a-f]{6}$/i);
      expect(bundle.theme.workspaceAccent).toMatch(/^#[0-9a-f]{6}$/i);
      expect(bundle.laptopCallouts.length).toBeGreaterThanOrEqual(3);
      expect(bundle.phoneCallouts.length).toBeGreaterThanOrEqual(3);
      for (const card of bundle.laptopCallouts) {
        expect(card.title.length).toBeGreaterThan(3);
        expect(card.detail.length).toBeGreaterThan(10);
        expect(typeof card.targetRoomIdx).toBe('number');
      }
    }
  });
});
