import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  FALLBACK_DRAFT_STATUS_NOTE,
  formatSidePortalStreamStepLabel,
  useSidePortalLiveStream,
} from './useSidePortalLiveStream';
import type { SidePortalLiveDraftPayload } from './sidePortalTypes';

const streamChatMock = vi.hoisted(() => vi.fn());

vi.mock('@api/domains/intelligence/philChatNdjsonStream', () => ({
  fetchPhilChatNdjsonStream: streamChatMock,
}));

const baseDraft: SidePortalLiveDraftPayload = {
  id: 'stream-1',
  kind: 'stewardship_note',
  title: 'Thank-You Note: Elena',
  donorName: 'Elena Morales',
  donorEmail: 'elena@moralesfamily.org',
  subject: 'Thank you',
  fallbackBody: 'Grounded fallback thank-you note.',
  prompt: 'Draft thank-you note.',
  citations: ['Gift #101'],
  autoStream: true,
};

describe('useSidePortalLiveStream', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('formats progress frame labels from explicit labels, tool names, and phases', () => {
    expect(
      formatSidePortalStreamStepLabel({
        type: 'step_v1',
        payload: { label: 'Reading verified gift history' },
      }),
    ).toBe('Reading verified gift history');

    expect(
      formatSidePortalStreamStepLabel({
        type: 'tool_start',
        payload: { toolName: 'get_finances' },
      }),
    ).toContain('Phil is ');

    expect(
      formatSidePortalStreamStepLabel({
        type: 'phase_v1',
        payload: { phase: 'Verifying citations' },
      }),
    ).toBe('Phil is verifying citations...');
  });

  it('streams deltas on autoStream and supports tone-adjusted redraftWithPhil', async () => {
    streamChatMock.mockImplementationOnce(
      (
        _params: unknown,
        opts: {
          onProgressFrame?: (f: { type: string; payload: Record<string, unknown> }) => void;
          onModelDelta?: (d: string) => void;
        },
      ) => {
        opts.onProgressFrame?.({ type: 'step_v1', payload: { label: 'Checking gifts' } });
        opts.onModelDelta?.('Dear Elena, ');
        return Promise.resolve({
          status: 'completed',
          message: {
            text: 'Dear Elena, thank you for your verified support.',
            evidence: { citations: [{ label: 'Gift Ledger #101' }] },
          },
        });
      },
    );

    const onDelta = vi.fn();
    const onComplete = vi.fn();
    const { result } = renderHook(() =>
      useSidePortalLiveStream({
        nonprofitId: 'np-1',
        draft: baseDraft,
        onDelta,
        onComplete,
      }),
    );

    await waitFor(() => {
      expect(result.current.isStreaming).toBe(false);
      expect(onComplete).toHaveBeenCalledWith(
        'Dear Elena, thank you for your verified support.',
        ['Gift #101', 'Gift Ledger #101'],
        false,
      );
    });
    expect(onDelta).toHaveBeenCalledWith('Dear Elena, ');

    // Tone redraft appends revision instruction and falls back cleanly on abstain
    streamChatMock.mockResolvedValueOnce({
      status: 'abstained',
      message: { text: '' },
    });

    await act(async () => {
      result.current.redraftWithPhil('warmer');
    });

    await waitFor(() => {
      expect(result.current.statusNote).toBe(FALLBACK_DRAFT_STATUS_NOTE);
    });
    expect(streamChatMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        prompt: expect.stringContaining('Revision note:'),
      }),
      expect.any(Object),
    );
  });
});
