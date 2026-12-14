import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, renderHook, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { WORKSPACE_CARD_KEYS, type AuditEvent, type PhilGrantPlaybookRow } from '@api';
import type { CardModule, CardSizeClass, CardSlot } from '@features/widgets';
import { CardFace, cardSize } from '@features/widgets';
import type { AnswerLibraryEntry } from '../../../workspace-v2/portfolio/answerLibraryModel';
import type {
  EnrichedApplicationRow,
  PortfolioData,
} from '../../../workspace-v2/hooks/usePortfolioData';
import { GrantsPageDataValue, type GrantsPageData } from '../../data/GrantsPageDataProvider';
import { LIBRARY_CARDS } from '.';
import { auditCard } from './auditCard';
import { libraryCard } from './libraryCard';
import { playbooksCard } from './playbooksCard';

const mockListPlaybooks = vi.fn<() => Promise<PhilGrantPlaybookRow[]>>();
const mockListAuditForOrg =
  vi.fn<(orgId: string) => Promise<{ data: AuditEvent[]; error: { message: string } | null }>>();

vi.mock('@api', async (importOriginal) => {
  const real = await importOriginal<typeof import('@api')>();
  return {
    ...real,
    listActiveGrantPlaybooks: () => mockListPlaybooks(),
    grantAuditEventsApi: {
      ...real.grantAuditEventsApi,
      listForOrg: (orgId: string) => mockListAuditForOrg(orgId),
    },
  };
});

const READY = { state: 'ready', error: null } as const;
const APPLICATIONS: EnrichedApplicationRow[] = [
  {
    id: 'app-1',
    status: 'in_progress',
    grant_opportunity: {
      title: 'Neighborhood Youth Fund',
      funder_name: 'City Foundation',
      deadline: null,
    },
  } as EnrichedApplicationRow,
];

function entry(
  id: string,
  label: string,
  fields: Partial<AnswerLibraryEntry> = {},
): AnswerLibraryEntry {
  return {
    id,
    label,
    text: 'Grounded answer.',
    supersededAt: null,
    supersedeKind: null,
    updatedAt: new Date().toISOString(),
    wordCount: 90,
    ...fields,
  };
}

const ANSWERS: AnswerLibraryEntry[] = [
  entry('ans-1', 'Mission and community served', { reuseCount: 2 }),
  entry('ans-2', 'Board governance overview', { updatedAt: '2024-01-10T00:00:00Z' }),
  entry('ans-3', 'Evaluation plan'),
];

const PLAYBOOK: PhilGrantPlaybookRow = {
  id: 'pb-1',
  slug: 'small-nonprofits',
  version: 2,
  title: 'Community Nonprofits Guide',
  body: 'Ground every claim in the record.',
  is_active: true,
  created_by: null,
  created_at: '2026-09-01T00:00:00Z',
  updated_at: '2026-09-01T00:00:00Z',
};

const AUDIT_EVENT: AuditEvent = {
  id: 'ev-1',
  applicationId: 'app-1',
  eventType: 'approval',
  summary: 'Signed off for submission.',
  actorId: 'user-1',
  detail: null,
  orderIndex: 0,
  createdAt: '2026-11-05T10:00:00Z',
};

function pageData(overrides: Partial<GrantsPageData> = {}): GrantsPageData {
  return {
    nonprofitId: 'np-1',
    applications: APPLICATIONS,
    roster: [],
    milestones: [],
    library: { current: ANSWERS, history: [] },
    viewer: { canSignOff: true },
    reads: { applications: READY, roster: READY, milestones: READY, library: READY },
    portfolio: { applications: APPLICATIONS } as PortfolioData,
    retry: vi.fn(),
    ...overrides,
  };
}

const makeClient = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });
const STILL = { arranging: false, busy: null, handle: null, onNextSize: null, onCornerDown: null };
const SIZES: Record<CardSizeClass, ReturnType<typeof cardSize>> = {
  '1x1': cardSize(1, 1),
  wide: cardSize(2, 1),
  tall: cardSize(1, 2),
  large: cardSize(2, 2),
};

function slotOf(
  module: CardModule,
  sizeClass: CardSizeClass,
  visibility: 'full' | 'summary' = 'full',
): CardSlot {
  const size = SIZES[sizeClass];
  return {
    card: module.card,
    visibility,
    savedSize: size,
    size,
    sizeClass,
    lifted: false,
    controls: STILL,
  };
}

function renderWith(data: GrantsPageData, ui: React.ReactElement, client = makeClient()) {
  return render(
    <QueryClientProvider client={client}>
      <GrantsPageDataValue value={data}>{ui}</GrantsPageDataValue>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mockListPlaybooks.mockResolvedValue([PLAYBOOK]);
  mockListAuditForOrg.mockResolvedValue({ data: [AUDIT_EVENT], error: null });
});

describe('LIBRARY_CARDS definitions', () => {
  it('registers library, playbooks, and audit with their pages.md sizes and closed-catalog keys', () => {
    expect(LIBRARY_CARDS.map((module) => module.card.key)).toEqual([
      'library',
      'playbooks',
      'audit',
    ]);
    const known = WORKSPACE_CARD_KEYS.grants as readonly string[];
    for (const module of LIBRARY_CARDS) expect(known).toContain(module.card.key);

    expect(libraryCard.card).toMatchObject({
      key: 'library',
      title: 'Answer Library',
      page: 'grants',
      group: 'grants',
      hasSummaryFace: false,
      fixed: false,
      minSize: cardSize(2, 1),
      maxSize: cardSize(2, 2),
      defaultSize: cardSize(2, 2),
      presets: [cardSize(2, 1), cardSize(2, 2)],
    });
    expect(playbooksCard.card).toMatchObject({
      key: 'playbooks',
      title: 'Grant Guide',
      group: 'grants',
      fixed: true,
    });
    expect(auditCard.card).toMatchObject({
      key: 'audit',
      title: 'Audit log',
      group: 'grants',
      fixed: true,
    });
  });

  it('surfaces loading, error with retry, empty, and ready states across all three cards', async () => {
    const retryLibrary = vi.fn();
    const wrapper = (data: GrantsPageData, client = makeClient()) =>
      function Wrapper({ children }: { children: React.ReactNode }) {
        return (
          <QueryClientProvider client={client}>
            <GrantsPageDataValue value={data}>{children}</GrantsPageDataValue>
          </QueryClientProvider>
        );
      };

    const loadingData = pageData({
      reads: { ...pageData().reads, library: { state: 'loading', error: null } },
    });
    expect(
      renderHook(() => libraryCard.useCardState(), { wrapper: wrapper(loadingData) }).result
        .current,
    ).toEqual({
      status: 'loading',
    });

    const errData = pageData({
      reads: { ...pageData().reads, library: { state: 'failed', error: 'down' } },
      retry: retryLibrary,
    });
    const libErr = renderHook(() => libraryCard.useCardState(), { wrapper: wrapper(errData) })
      .result.current;
    if (libErr.status === 'error') libErr.retry();
    expect(retryLibrary).toHaveBeenCalledTimes(1);

    const emptyData = pageData({ library: { current: [], history: [] } });
    expect(
      renderHook(() => libraryCard.useCardState(), { wrapper: wrapper(emptyData) }).result.current
        .status,
    ).toBe('empty');

    mockListPlaybooks.mockRejectedValueOnce(new Error('network'));
    mockListAuditForOrg.mockResolvedValueOnce({ data: [], error: { message: 'denied' } });
    const pbHook = renderHook(() => playbooksCard.useCardState(), { wrapper: wrapper(pageData()) });
    const auHook = renderHook(() => auditCard.useCardState(), { wrapper: wrapper(pageData()) });
    expect(pbHook.result.current).toEqual({ status: 'loading' });
    await waitFor(() => expect(pbHook.result.current.status).toBe('error'));
    await waitFor(() => expect(auHook.result.current.status).toBe('error'));

    mockListPlaybooks.mockResolvedValueOnce([PLAYBOOK]);
    mockListAuditForOrg.mockResolvedValueOnce({ data: [AUDIT_EVENT], error: null });
    if (pbHook.result.current.status === 'error') pbHook.result.current.retry();
    if (auHook.result.current.status === 'error') auHook.result.current.retry();
    await waitFor(() => expect(pbHook.result.current).toEqual({ status: 'ready' }));
    await waitFor(() => expect(auHook.result.current).toEqual({ status: 'ready' }));
  });
});

describe('faces and pop-ups', () => {
  it('renders Answer Library figure stencil across wide, large, and summary sizes', () => {
    const { rerender } = renderWith(
      pageData(),
      <CardFace module={libraryCard} slot={slotOf(libraryCard, 'wide')} />,
    );
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText('answers')).toBeInTheDocument();
    expect(screen.getByText('Check before reuse')).toBeInTheDocument();
    expect(screen.getByText('1 older than 6 months; 2 recent.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Open library' })).toBeNull();

    rerender(
      <QueryClientProvider client={makeClient()}>
        <GrantsPageDataValue value={pageData()}>
          <CardFace module={libraryCard} slot={slotOf(libraryCard, 'large')} open={vi.fn()} />
        </GrantsPageDataValue>
      </QueryClientProvider>,
    );
    expect(screen.getByRole('button', { name: 'Open library' })).toBeInTheDocument();

    rerender(
      <QueryClientProvider client={makeClient()}>
        <GrantsPageDataValue value={pageData()}>
          <CardFace module={libraryCard} slot={slotOf(libraryCard, 'large', 'summary')} />
        </GrantsPageDataValue>
      </QueryClientProvider>,
    );
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText('Check before reuse')).toBeInTheDocument();
  });

  it('renders the Grant Guide and Audit log stencil faces from React Query reads, including summary', async () => {
    const { rerender } = renderWith(
      pageData(),
      <>
        <CardFace module={playbooksCard} slot={slotOf(playbooksCard, '1x1')} />
        <CardFace module={auditCard} slot={slotOf(auditCard, '1x1')} />
      </>,
    );
    expect(await screen.findByText('Community Nonprofits Guide · v2')).toBeInTheDocument();
    expect(screen.getByText('guide')).toBeInTheDocument();
    expect(await screen.findByText('Approval on Neighborhood Youth Fund')).toBeInTheDocument();
    expect(screen.getByText('Signed off for submission.')).toBeInTheDocument();
    expect(screen.getByText('Nov 5, 2026')).toBeInTheDocument();

    rerender(
      <QueryClientProvider client={makeClient()}>
        <GrantsPageDataValue value={pageData()}>
          <CardFace module={playbooksCard} slot={slotOf(playbooksCard, '1x1', 'summary')} />
          <CardFace module={auditCard} slot={slotOf(auditCard, '1x1', 'summary')} />
        </GrantsPageDataValue>
      </QueryClientProvider>,
    );
    expect(
      await screen.findByText('Standing rules and funder playbooks on record.'),
    ).toBeInTheDocument();
    expect(screen.getByText('changes on record')).toBeInTheDocument();
    expect(screen.getByText('Totals only.')).toBeInTheDocument();
    expect(screen.queryByText('Approval on Neighborhood Youth Fund')).toBeNull();
  });

  it('declares expanded stencils and no legacy Popups for library, playbooks, and audit', () => {
    expect(libraryCard.expanded?.kind).toBe('media-gallery');
    expect(playbooksCard.expanded?.kind).toBe('dossier-split');
    expect(auditCard.expanded?.kind).toBe('dossier-split');
    for (const mod of LIBRARY_CARDS) {
      expect(mod.Popup).toBeUndefined();
    }
  });
});
