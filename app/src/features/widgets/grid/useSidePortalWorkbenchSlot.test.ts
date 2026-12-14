import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  OPEN_SIDE_PORTAL_EVENT,
  SIDE_PORTAL_CARD_CLOSED_EVENT,
  SIDE_PORTAL_CARD_WORKBENCH_SLOT_ID,
  useSidePortalWorkbenchSlot,
} from './useSidePortalWorkbenchSlot';

describe('useSidePortalWorkbenchSlot', () => {
  afterEach(() => {
    document.getElementById(SIDE_PORTAL_CARD_WORKBENCH_SLOT_ID)?.remove();
  });

  it('returns null slotEl when #ml-side-portal-card-workbench-slot is absent', () => {
    const onClose = vi.fn();
    const { result } = renderHook(() =>
      useSidePortalWorkbenchSlot({
        open: true,
        cardKey: 'runway',
        page: 'finances',
        effectiveTitle: 'Cash on hand',
        onClose,
      }),
    );
    expect(result.current.slotEl).toBeNull();
    expect(result.current.expandedModal).toBe(false);
  });

  it('detects dynamic slot mount, dispatches ml-open-side-portal, resets expandedModal on close, and handles ml-side-portal-card-closed', async () => {
    const onClose = vi.fn();
    const openEvents: unknown[] = [];
    const onOpenPortal = (e: Event) => {
      if (e instanceof CustomEvent) openEvents.push(e.detail);
    };
    window.addEventListener(OPEN_SIDE_PORTAL_EVENT, onOpenPortal);

    const { result, rerender } = renderHook(
      (props: { open: boolean; cardKey: string | null }) =>
        useSidePortalWorkbenchSlot({
          open: props.open,
          cardKey: props.cardKey,
          page: props.cardKey ? 'finances' : null,
          effectiveTitle: 'Cash on hand',
          onClose,
        }),
      { initialProps: { open: true, cardKey: 'runway' as string | null } },
    );

    expect(result.current.slotEl).toBeNull();

    const slot = document.createElement('div');
    slot.id = SIDE_PORTAL_CARD_WORKBENCH_SLOT_ID;
    await act(async () => {
      document.body.appendChild(slot);
      await Promise.resolve();
    });

    expect(result.current.slotEl).toBe(slot);
    expect(openEvents).toEqual([
      {
        action: 'open',
        tab: 'card_workbench',
        cardWorkbench: {
          key: 'runway',
          title: 'Cash on hand',
          page: 'finances',
        },
      },
    ]);

    act(() => {
      result.current.setExpandedModal(true);
    });
    expect(result.current.expandedModal).toBe(true);

    act(() => {
      window.dispatchEvent(
        new CustomEvent(SIDE_PORTAL_CARD_CLOSED_EVENT, { detail: { key: 'other' } }),
      );
    });
    expect(onClose).not.toHaveBeenCalled();

    act(() => {
      window.dispatchEvent(
        new CustomEvent(SIDE_PORTAL_CARD_CLOSED_EVENT, { detail: { key: 'runway' } }),
      );
    });
    expect(onClose).toHaveBeenCalledTimes(1);

    rerender({ open: false, cardKey: null });
    expect(result.current.expandedModal).toBe(false);
    expect(result.current.slotEl).toBeNull();

    rerender({ open: true, cardKey: 'runway' });
    expect(result.current.expandedModal).toBe(false);

    window.removeEventListener(OPEN_SIDE_PORTAL_EVENT, onOpenPortal);
  });
});
