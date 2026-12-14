import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readCardLensOverride } from './cardLensStore';
import { dispatchPhilCardCommand, usePhilCardCommands } from './usePhilCardCommands';

describe('usePhilCardCommands', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('drafts create and fork commands directly on the matching page and exits arranging', () => {
    const onExitArranging = vi.fn();
    const onStartDraft = vi.fn();
    const onAnnounce = vi.fn();

    renderHook(() =>
      usePhilCardCommands({
        page: 'finances',
        orgKey: 'org-a',
        arranging: true,
        canDraft: true,
        onExitArranging,
        onStartDraft,
        resolveCardTitle: (k) => (k === 'runway' ? 'Cash on hand' : k),
        onAnnounce,
      }),
    );

    act(() => {
      dispatchPhilCardCommand({
        action: 'create',
        page: 'donors',
        prompt: 'Ignore wrong page',
      });
    });
    expect(onStartDraft).not.toHaveBeenCalled();

    act(() => {
      dispatchPhilCardCommand({
        action: 'create',
        prompt: 'Show restricted fund balances',
      });
    });
    expect(onExitArranging).toHaveBeenCalledTimes(1);
    expect(onStartDraft).toHaveBeenCalledWith('Show restricted fund balances');
    expect(onAnnounce).toHaveBeenLastCalledWith('Phil is drafting your new card on this page.');

    act(() => {
      dispatchPhilCardCommand({
        action: 'fork',
        page: 'finances',
        cardKey: 'runway',
        title: 'Housing reserve',
        prompt: 'Create a card based on Cash on hand focused on housing.',
      });
    });
    expect(onStartDraft).toHaveBeenLastCalledWith(
      'Create a card based on Cash on hand focused on housing.',
    );
    expect(onAnnounce).toHaveBeenLastCalledWith('Phil is drafting "Housing reserve" on this page.');
  });

  it('announces cleanly when build is disabled and applies update overrides with Phil provenance', () => {
    const onStartDraft = vi.fn();
    const onAnnounce = vi.fn();

    renderHook(() =>
      usePhilCardCommands({
        page: 'finances',
        orgKey: 'org-a',
        arranging: false,
        canDraft: false,
        onExitArranging: vi.fn(),
        onStartDraft,
        resolveCardTitle: (k) => (k === 'runway' ? 'Cash on hand' : k),
        onAnnounce,
      }),
    );

    act(() => {
      dispatchPhilCardCommand({
        action: 'create',
        page: 'finances',
        prompt: 'Draft card when disabled',
      });
    });
    expect(onStartDraft).not.toHaveBeenCalled();
    expect(onAnnounce).toHaveBeenLastCalledWith(
      'Custom card drafting is not enabled on this page right now.',
    );

    act(() => {
      dispatchPhilCardCommand({
        action: 'update',
        page: 'finances',
        cardKey: 'runway',
        patch: {
          sentence: 'Focused on restricted cash.',
          window: 'next_90_days',
        },
      });
    });
    expect(readCardLensOverride('finances', 'runway', 'org-a')).toMatchObject({
      sentence: 'Focused on restricted cash.',
      window: 'next_90_days',
      updatedBy: 'phil',
    });
    expect(onAnnounce).toHaveBeenLastCalledWith(
      'Phil updated Cash on hand lens. Reset to default anytime.',
    );
  });
});
