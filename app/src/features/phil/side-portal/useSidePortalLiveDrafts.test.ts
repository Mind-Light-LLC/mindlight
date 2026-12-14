import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  LIVE_DRAFTS_STORAGE_KEY,
  buildSetupLiveDonorDraft,
  readSidePortalFlag,
  useSidePortalLiveDrafts,
  writeSidePortalFlag,
} from './useSidePortalLiveDrafts';
import type { SidePortalLiveDraftPayload } from './sidePortalTypes';

vi.mock('@api', () => ({}));

function makeDraft(id: string, initialBody?: string): SidePortalLiveDraftPayload {
  return {
    id,
    kind: 'stewardship_note',
    title: `Draft ${id}`,
    donorName: 'Elena Morales',
    donorEmail: 'elena@moralesfamily.org',
    subject: 'Thank you',
    ...(initialBody !== undefined ? { initialBody } : {}),
    fallbackBody: 'Fallback body text.',
    prompt: 'Draft note.',
    citations: ['Gift #1'],
    autoStream: false,
  };
}

describe('useSidePortalLiveDrafts', () => {
  afterEach(() => {
    cleanup();
    window.sessionStorage.clear();
  });

  it('reads and writes boolean session flags safely', () => {
    expect(readSidePortalFlag('ml_test_flag', false)).toBe(false);
    writeSidePortalFlag('ml_test_flag', true);
    expect(readSidePortalFlag('ml_test_flag', false)).toBe(true);
    writeSidePortalFlag('ml_test_flag', false);
    expect(readSidePortalFlag('ml_test_flag', true)).toBe(false);
  });

  it('upserts live drafts, preserves existing initialBody when incoming is empty, updates edits, and bounds storage to 20 items', () => {
    const { result, unmount } = renderHook(() => useSidePortalLiveDrafts('np-1'));

    act(() => {
      result.current.upsertLiveDraft(makeDraft('d-1', 'Initial seeded body.'));
    });
    expect(result.current.liveDrafts['d-1']?.initialBody).toBe('Initial seeded body.');
    expect(result.current.liveDraftArtifacts[0]?.liveDraftId).toBe('d-1');

    // Re-upserting with empty initialBody keeps existing non-empty initialBody
    act(() => {
      result.current.upsertLiveDraft(makeDraft('d-1', ''));
    });
    expect(result.current.liveDrafts['d-1']?.initialBody).toBe('Initial seeded body.');

    // Re-upserting with non-empty initialBody updates initialBody
    act(() => {
      result.current.upsertLiveDraft(makeDraft('d-1', 'Updated background body.'));
    });
    expect(result.current.liveDrafts['d-1']?.initialBody).toBe('Updated background body.');

    // Patching edits persists across remounts
    act(() => {
      result.current.updateLiveDraft('d-1', { subject: 'Edited Subject' });
    });
    unmount();

    const remounted = renderHook(() => useSidePortalLiveDrafts('np-1'));
    expect(remounted.result.current.liveDrafts['d-1']?.subject).toBe('Edited Subject');

    // Bounded to 20 stored entries
    act(() => {
      for (let i = 0; i < 25; i += 1) {
        remounted.result.current.upsertLiveDraft(makeDraft(`cap-${i}`, `Body ${i}`));
      }
    });
    const stored = JSON.parse(
      window.sessionStorage.getItem(LIVE_DRAFTS_STORAGE_KEY) ?? '[]',
    ) as unknown[];
    expect(stored).toHaveLength(20);
  });

  it('builds a live donor draft payload from setup values', () => {
    const draft = buildSetupLiveDonorDraft('Recurring Donors', '', ['Donors Ledger']);
    expect(draft.kind).toBe('stewardship_note');
    expect(draft.autoStream).toBe(true);
    expect(draft.title).toBe('Recurring Donors Stewardship Update');
    expect(draft.citations).toEqual(['Donors Ledger']);
  });
});
