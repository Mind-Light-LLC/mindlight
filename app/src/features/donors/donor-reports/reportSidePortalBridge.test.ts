import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CLOSE_DONOR_CARD_POPUP_EVENT,
  OPEN_SIDE_PORTAL_EVENT,
  buildThankYouLiveDraft,
  openLiveDraftInSidePortal,
  stageLiveDraftInSidePortal,
  type SidePortalEventDetail,
} from './reportSidePortalBridge';

describe('reportSidePortalBridge', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('stages a draft silently with backgroundOnly=true and autoStream=false', () => {
    const received: SidePortalEventDetail[] = [];
    const listener = (e: Event) => received.push((e as CustomEvent<SidePortalEventDetail>).detail);
    window.addEventListener(OPEN_SIDE_PORTAL_EVENT, listener);
    try {
      const draft = buildThankYouLiveDraft({
        giftId: 'g-1',
        donorName: 'Ada Lovelace',
        donorEmail: 'ada@example.org',
        amount: 250,
        date: '2026-04-10',
        donorYtdTotal: 250,
        year: 2026,
      });
      stageLiveDraftInSidePortal(draft);
      expect(received).toHaveLength(1);
      expect(received[0]).toMatchObject({
        action: 'open',
        tab: 'live_draft',
        backgroundOnly: true,
        liveDraft: { id: 'thank-you-g-1', autoStream: false },
      });
    } finally {
      window.removeEventListener(OPEN_SIDE_PORTAL_EVENT, listener);
    }
  });

  it('closes the donor popup and opens live_draft in the Side Portal', () => {
    const received: SidePortalEventDetail[] = [];
    let closed = 0;
    const onOpen = (e: Event) => received.push((e as CustomEvent<SidePortalEventDetail>).detail);
    const onClose = () => {
      closed += 1;
    };
    const closeProp = vi.fn();
    window.addEventListener(OPEN_SIDE_PORTAL_EVENT, onOpen);
    window.addEventListener(CLOSE_DONOR_CARD_POPUP_EVENT, onClose);
    try {
      const draft = buildThankYouLiveDraft({
        giftId: 'g-2',
        donorName: 'Grace Hopper',
        amount: 500,
        date: '2026-05-01',
        donorYtdTotal: 500,
        year: 2026,
      });
      openLiveDraftInSidePortal(draft, closeProp);
      expect(closeProp).toHaveBeenCalledTimes(1);
      expect(closed).toBe(1);
      expect(received).toHaveLength(1);
      expect(received[0].backgroundOnly).toBeUndefined();
      expect(received[0].liveDraft.autoStream).toBe(true);
    } finally {
      window.removeEventListener(OPEN_SIDE_PORTAL_EVENT, onOpen);
      window.removeEventListener(CLOSE_DONOR_CARD_POPUP_EVENT, onClose);
    }
  });
});
