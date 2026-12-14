import { describe, expect, it } from 'vitest';
import { resolveKnownDashboardTab } from '@hooks/useDashboardActiveTab';
import { DISCIPLINE_AUTHORITIES } from './disciplineSpecs';
import {
  STAKEHOLDER_CARD_CATALOG,
  findStakeholderRoom,
  resolveCardAuthority,
  resolveCardDocumentSpec,
  resolveCardStencil,
  resolveRoomLayout,
  roomsForStakeholder,
} from './stakeholderCardCatalog';
import {
  CARD_SIZE_SPANS,
  STAKEHOLDER_CHART_VARIANTS,
  STAKEHOLDER_STENCIL_KINDS,
  WORKSPACE_STAKEHOLDER_KINDS,
} from './types';

describe('stakeholderCardCatalog', () => {
  it('covers all six disciplines with multi-card bento rooms, valid tab keys, spans, authority, PDF specs, and lineage', () => {
    const seenActionIds = new Set<string>();
    for (const kind of WORKSPACE_STAKEHOLDER_KINDS) {
      const entry = STAKEHOLDER_CARD_CATALOG[kind];
      expect(entry.kind).toBe(kind);
      expect(entry.primaryRooms.length).toBeGreaterThan(0);
      expect(entry.moreRooms.length).toBeGreaterThan(0);
      const rooms = roomsForStakeholder(kind);
      expect(rooms[0].railGroup).toBe('primary');
      expect(new Set(rooms.map((r) => r.key)).size).toBe(rooms.length);
      expect(new Set(rooms.map((r) => r.label)).size).toBe(rooms.length);
      for (const r of rooms) {
        expect(
          resolveKnownDashboardTab(r.key),
          `${kind}:${r.key} must remain clickable and routable`,
        ).toBe(r.key);
        if (r.key !== 'settings') {
          expect(
            r.cards.length,
            `${kind}:${r.key} should carry >= 3 bento cards`,
          ).toBeGreaterThanOrEqual(3);
        }
        for (const c of r.cards) {
          expect(CARD_SIZE_SPANS).toContain(c.defaultSpan);
          expect(DISCIPLINE_AUTHORITIES).toContain(resolveCardAuthority(c));
          expect(c.source.length).toBeGreaterThan(0);
          expect(c.lineage.tables.length).toBeGreaterThan(0);
          expect(c.lineage.apiBarrel.startsWith('@api/')).toBe(true);
          expect(c.emptyState.actionTarget).toMatch(/^(tab|settings|genesis):[a-z-]+$/);
          const doc = resolveCardDocumentSpec(c, 'Test Org');
          expect(doc.title.length).toBeGreaterThan(0);
          expect(doc.clause.length).toBeGreaterThan(0);
          expect(
            `${c.title}${c.source}${c.emptyState.sentence}${doc.title}${doc.clause}`,
          ).not.toMatch(/\u2014/);
          if (c.actionId) seenActionIds.add(c.actionId);
        }
      }
    }
    expect(seenActionIds.size).toBeGreaterThanOrEqual(37);
  });

  it('resolves canonical and legacy room aliases cleanly', () => {
    expect(findStakeholderRoom('donor', 'giving')?.key).toBe('home');
    expect(findStakeholderRoom('corporate', 'matching-pool')?.key).toBe('giving');
    expect(findStakeholderRoom('foundation', 'portfolio')?.key).toBe('home');
    expect(findStakeholderRoom('board', 'cash-runway')?.key).toBe('fiduciary');
  });

  it('merges persisted spans over defaults and keeps unsaved cards after', () => {
    const home = roomsForStakeholder('nonprofit')[0];
    const merged = resolveRoomLayout(home, [
      { cardKey: 'custom-workspaces', sizeSpan: '2x2', positionIndex: 0, hidden: false },
      { cardKey: 'unknown', sizeSpan: '1x1', positionIndex: 1, hidden: false },
    ]);
    expect(merged.map((m) => [m.definition.key, m.sizeSpan])).toEqual([
      ['custom-workspaces', '2x2'],
      ['needs-you', '2x1'],
      ['charity-daily-cash-pulse', '1x1'],
      ['charity-next-deadline', '1x1'],
    ]);
  });

  it('declares valid stencil metadata on every external stakeholder card covering all 10 stencils and 8 chart variants', () => {
    const externalKinds = WORKSPACE_STAKEHOLDER_KINDS.filter((k) => k !== 'nonprofit');
    const seenStencils = new Set<string>();
    const seenChartVariants = new Set<string>();

    for (const kind of externalKinds) {
      for (const room of roomsForStakeholder(kind)) {
        for (const c of room.cards) {
          expect(c.stencil, `${kind}:${room.key}:${c.key} must declare stencil`).toBeDefined();
          const resolved = resolveCardStencil(c);
          expect(STAKEHOLDER_STENCIL_KINDS).toContain(resolved.kind);
          seenStencils.add(resolved.kind);
          if (resolved.kind === 'chart') {
            expect(STAKEHOLDER_CHART_VARIANTS).toContain(resolved.variant);
            seenChartVariants.add(resolved.variant);
          }
        }
      }
    }

    for (const kind of STAKEHOLDER_STENCIL_KINDS) {
      expect(seenStencils.has(kind), `Missing stencil kind: ${kind}`).toBe(true);
    }
    for (const variant of STAKEHOLDER_CHART_VARIANTS) {
      expect(seenChartVariants.has(variant), `Missing chart variant: ${variant}`).toBe(true);
    }
  });
});
