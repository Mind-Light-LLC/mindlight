// @vitest-environment jsdom
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { AuditEvent } from '@api';
import type { ExpandedStencilContext } from '@features/widgets';
import type { PortfolioData } from '../../../workspace-v2/hooks/usePortfolioData';
import { GrantsPageDataValue, type GrantsPageData } from '../../data/GrantsPageDataProvider';
import { auditCard } from './auditCard';
import { useAuditExpandedModel } from './auditExpanded';

vi.mock('@api', async (importOriginal) => {
  const real = await importOriginal<typeof import('@api')>();
  const events: AuditEvent[] = [
    {
      id: 'ev-1',
      applicationId: 'app-1',
      eventType: 'approval',
      summary: 'Approved Youth Grant',
      actorId: 'user-1',
      detail: null,
      orderIndex: 1,
      createdAt: '2026-06-01T00:00:00Z',
    },
  ];
  return {
    ...real,
    grantAuditEventsApi: {
      ...real.grantAuditEventsApi,
      listForOrg: vi.fn().mockResolvedValue({ data: events, error: null }),
    },
  };
});

const READY = { state: 'ready', error: null } as const;

function makeData(): GrantsPageData {
  return {
    nonprofitId: 'np-1',
    applications: [],
    roster: [],
    milestones: [],
    library: { current: [], history: [] },
    viewer: { canSignOff: true },
    reads: { applications: READY, roster: READY, milestones: READY, library: READY },
    portfolio: {
      applications: [],
      roster: [],
      loading: false,
      applicationsError: null,
      rosterError: null,
      refetch: vi.fn(),
    } as unknown as PortfolioData,
    retry: vi.fn(),
  };
}

describe('useAuditExpandedModel', () => {
  it('loads audit events into dossier items', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const ctx: ExpandedStencilContext = {
      card: auditCard.card,
      page: 'grants',
      visibility: 'full',
      orgKey: 'np-1',
      collapse: vi.fn(),
      open: vi.fn(),
    };
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(
        QueryClientProvider,
        { client: qc },
        React.createElement(GrantsPageDataValue, { value: makeData() }, children),
      );
    const { result } = renderHook(() => useAuditExpandedModel(ctx), { wrapper });
    await waitFor(() => expect(result.current.items).toHaveLength(1));
    expect(result.current.items[0]?.title).toBe('Approved Youth Grant');
  });
});
