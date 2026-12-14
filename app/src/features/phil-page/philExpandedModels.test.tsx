import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { ExpandedStencilContext } from '@features/widgets';
import { buildPhilCardModules } from './philActionCards';
import { PhilCardsDataProvider } from './philCardsRuntime';
import {
  useActivityExpandedModel,
  useConnectionsExpandedModel,
  useGuardrailsExpandedModel,
} from './philExpandedModels';
import type { PhilPageData } from './usePhilPageData';

function makeData(over: Partial<PhilPageData> = {}): PhilPageData {
  return {
    ledger: { kind: 'ready', waiting: 1, working: 0 },
    waiting: [
      {
        id: 'w-1',
        title: 'Approve grant',
        workspaceTabId: 'grants',
        createdAt: '2026-11-16T10:00:00Z',
        updatedAt: '2026-11-16T10:00:00Z',
      } as never,
    ],
    working: [],
    retryLedger: vi.fn(),
    jobControl: { canCancel: false, cancellingJobId: null, error: null, cancel: vi.fn() },
    guardrails: {
      loading: false,
      error: false,
      canEdit: true,
      saving: false,
      saveError: null,
      state: {
        paused: false,
        pauseReason: null,
        pausedAt: null,
        autoEnabled: false,
        autoMaxAmountCents: 0,
        allowExternalSendAuto: false,
        updatedAt: '2026-11-16T10:00:00Z',
      } as never,
      retry: vi.fn(),
      save: vi.fn().mockResolvedValue(true),
    },
    log: {
      readable: true,
      rows: [],
      loading: false,
      error: false,
      hasMore: false,
      loadingMore: false,
      loadMore: vi.fn(),
      retry: vi.fn(),
    },
    conversations: { rows: [], loading: false, error: false, retry: vi.fn() },
    doors: [
      { id: 'web', name: 'Workspace', detail: 'Active', status: 'Active', tone: 'on' },
      { id: 'agents', name: 'Outside agents', detail: 'Off', status: 'Off', tone: 'off' },
    ],
    channelUsage: { kind: 'unavailable' },
    reach: [],
    openTab: vi.fn(),
    nonprofitId: 'np-1',
    userId: 'u-1',
    isAdminViewer: true,
    team: [],
    textOnPlan: true,
    ...over,
  };
}

describe('philExpandedModels', () => {
  const mods = buildPhilCardModules(true);
  const mkCtx = (key: string): ExpandedStencilContext => ({
    card: mods.find((m) => m.card.key === key)!.card,
    page: 'home',
    visibility: 'full',
    orgKey: 'np-1',
    collapse: vi.fn(),
    open: vi.fn(),
    onDataMutated: vi.fn(),
  });

  it('filters connections and routes manage-keys for admins', () => {
    const data = makeData();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <PhilCardsDataProvider data={data} now={new Date('2026-11-16T12:00:00Z')}>
        {children}
      </PhilCardsDataProvider>
    );
    const { result } = renderHook(() => useConnectionsExpandedModel(mkCtx('connections')), {
      wrapper,
    });
    expect(result.current.items).toHaveLength(2);
    act(() => {
      result.current.handlers?.onSelectChip?.({ groupId: 'lens', chipId: 'on' });
    });
    expect(result.current.items).toHaveLength(1);
    act(() => {
      result.current.handlers?.onAction?.({ actionId: 'manage-keys' });
    });
    expect(data.openTab).toHaveBeenCalledWith('settings:integrations');
  });

  it('saves guardrails patches via studio chip selection and confirm actions', async () => {
    const data = makeData();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <PhilCardsDataProvider data={data} now={new Date('2026-11-16T12:00:00Z')}>
        {children}
      </PhilCardsDataProvider>
    );
    const { result } = renderHook(() => useGuardrailsExpandedModel(mkCtx('guardrails')), {
      wrapper,
    });
    act(() => {
      result.current.handlers?.onSelectChip?.({ groupId: 'mode', chipId: 'auto' });
      result.current.handlers?.onSelectChip?.({ groupId: 'ceiling', chipId: '1000' });
    });
    await act(async () => {
      await result.current.handlers?.onAction?.({ actionId: 'save-guardrails' });
    });
    expect(data.guardrails.save).toHaveBeenCalledWith({
      autoEnabled: true,
      autoMaxAmountCents: 100_000,
      allowExternalSendAuto: false,
    });
  });

  it('scopes activity graph to admin vs member and opens review-waiting', () => {
    const data = makeData();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <PhilCardsDataProvider data={data} now={new Date('2026-11-16T12:00:00Z')}>
        {children}
      </PhilCardsDataProvider>
    );
    const { result } = renderHook(() => useActivityExpandedModel(mkCtx('activity')), { wrapper });
    expect(result.current.graph?.kind).toBe('bars');
    act(() => {
      result.current.handlers?.onAction?.({ actionId: 'review-waiting' });
    });
    expect(data.openTab).toHaveBeenCalled();
  });
});
