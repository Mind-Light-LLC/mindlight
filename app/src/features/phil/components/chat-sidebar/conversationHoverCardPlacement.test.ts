import { describe, expect, it } from 'vitest';
import { computeConversationHoverCardPlacement } from './conversationHoverCardPlacement';

const rect = (
  partial: Partial<DOMRect> & { left: number; right: number; top: number; bottom: number },
) =>
  ({
    x: partial.left,
    y: partial.top,
    width: partial.right - partial.left,
    height: partial.bottom - partial.top,
    ...partial,
    toJSON() {
      return {};
    },
  }) as DOMRect;

describe('computeConversationHoverCardPlacement', () => {
  it('docks below row when sidebar is too narrow for beside placement', () => {
    const row = rect({ left: 12, right: 200, top: 160, bottom: 188 });
    const sidebar = rect({ left: 8, right: 216, top: 40, bottom: 900 });
    const p = computeConversationHoverCardPlacement({
      rowRect: row,
      sidebarRect: sidebar,
      cardHeightEstimate: 120,
    });
    expect(p.top).toBeGreaterThanOrEqual(row.bottom);
    expect(p.left).toBeGreaterThanOrEqual(sidebar.left + 4);
    expect(p.width).toBeGreaterThan(150);
  });

  it('places to the right when it fits inside the sidebar rail', () => {
    const sidebar = rect({ left: 180, right: 560, top: 40, bottom: 900 });
    const row = rect({ left: 200, right: 246, top: 160, bottom: 185 });
    const p = computeConversationHoverCardPlacement({
      rowRect: row,
      sidebarRect: sidebar,
      cardHeightEstimate: 100,
    });
    expect(p.left).toBeGreaterThanOrEqual(row.right + 4);
    expect(p.left + p.width).toBeLessThanOrEqual(sidebar.right - 4);
  });
});
