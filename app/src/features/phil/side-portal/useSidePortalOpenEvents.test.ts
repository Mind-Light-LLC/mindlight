import { act, cleanup, fireEvent, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { openSidePortal, type SidePortalLiveDraftPayload } from './sidePortalTypes';
import { openExternalPortalUrl, useSidePortalOpenEvents } from './useSidePortalOpenEvents';

const sampleDraft: SidePortalLiveDraftPayload = {
  id: 'ev-1',
  kind: 'stewardship_note',
  title: 'Thank-You Note',
  subject: 'Thank you',
  fallbackBody: 'Thank you.',
  prompt: 'Draft note.',
  citations: ['Gift #1'],
  autoStream: false,
};

describe('useSidePortalOpenEvents', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it('routes Cmd+. keyboard toggles, external URLs, and live drafts while ignoring card_workbench and setupKind action events', () => {
    const setOpen = vi.fn();
    const setWide = vi.fn();
    const setActivePortalTabId = vi.fn();
    const openExternalUrl = vi.fn();
    const openLiveDraftTab = vi.fn();
    const upsertLiveDraft = vi.fn((d: SidePortalLiveDraftPayload) => d);

    renderHook(() =>
      useSidePortalOpenEvents({
        liveDraftArtifacts: [],
        liveDrafts: {},
        setOpen,
        setWide,
        setActivePortalTabId,
        openExternalUrl,
        openLiveDraftTab,
        upsertLiveDraft,
      }),
    );

    // Keyboard Cmd+. toggle
    fireEvent.keyDown(window, { key: '.', metaKey: true });
    expect(setOpen).toHaveBeenCalledTimes(1);

    // URL dispatch opens external URL without opening Side Portal iframe tab
    setOpen.mockClear();
    act(() => {
      openSidePortal({ url: 'https://grants.gov/opportunity/1' });
    });
    expect(openExternalUrl).toHaveBeenCalledWith('https://grants.gov/opportunity/1');
    expect(setOpen).not.toHaveBeenCalled();

    // Background-only registration does not call openLiveDraftTab or setOpen
    act(() => {
      openSidePortal({ backgroundOnly: true, liveDraft: sampleDraft });
    });
    expect(upsertLiveDraft).toHaveBeenCalledWith(sampleDraft);
    expect(openLiveDraftTab).not.toHaveBeenCalled();
    expect(setOpen).not.toHaveBeenCalled();

    // Active liveDraft open calls openLiveDraftTab and applies wide mode
    act(() => {
      openSidePortal({ wide: true, liveDraft: sampleDraft });
    });
    expect(setWide).toHaveBeenCalledWith(true);
    expect(openLiveDraftTab).toHaveBeenCalledWith(sampleDraft);

    // Requesting cardWorkbench or setupKind is ignored because actions open in centered Modals
    setOpen.mockClear();
    setActivePortalTabId.mockClear();
    act(() => {
      openSidePortal({
        tab: 'card_workbench',
        cardWorkbench: {
          key: 'finances-spending',
          title: 'Spending Breakdown',
          page: 'financials',
        },
      });
      openSidePortal({ setupKind: 'donor_email' });
    });
    expect(setActivePortalTabId).not.toHaveBeenCalled();
    expect(setOpen).not.toHaveBeenCalled();

    // Requesting tab: 'live_draft' with no drafts opens Portal launcher rather than a setup form
    act(() => {
      openSidePortal({ tab: 'live_draft' });
    });
    expect(setActivePortalTabId).toHaveBeenCalledWith('launcher');
    expect(setOpen).toHaveBeenCalledWith(true);
  });

  it('opens safe https URLs in a new tab with noopener,noreferrer via openExternalPortalUrl', () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    openExternalPortalUrl('grants.gov/detail');
    expect(openSpy).toHaveBeenCalledWith(
      'https://grants.gov/detail',
      '_blank',
      'noopener,noreferrer',
    );

    openSpy.mockClear();
    openExternalPortalUrl('javascript:alert(1)');
    expect(openSpy).not.toHaveBeenCalled();
  });
});
