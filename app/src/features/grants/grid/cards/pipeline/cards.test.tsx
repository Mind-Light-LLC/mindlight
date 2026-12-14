import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, renderHook, screen, within } from '@testing-library/react';
import type {
  CardModule,
  CardPopupFilter,
  CardSize,
  CardSizeClass,
  CardSlot,
} from '@features/widgets';
import { CardFace, cardSize } from '@features/widgets';
import type { EnrichedApplicationRow } from '../../../workspace-v2/hooks/usePortfolioData';
import type { PortfolioData } from '../../../workspace-v2/hooks/usePortfolioData';
import { formatCompactAmount as usd } from '../../../workspace-v2/portfolio/statusModel';
import { GrantsPageDataValue } from '../../data/GrantsPageDataProvider';
import type { GrantsPageData, GrantsRead } from '../../data/GrantsPageDataProvider';
import type { GrantsCardLink } from '../../deepLinks';
import { GrantsOpenLinkProvider } from '../../openLink';
import { PIPELINE_CARDS, applicationsCard, draftCard, matchesCard } from './index';

vi.mock('@contexts/WorkspaceContext', () => ({
  useWorkspace: () => ({ isAdminOrFounder: false }),
}));

const NOW = Date.now();
const inDays = (days: number) => new Date(NOW + days * 86_400_000).toISOString();
const READY = { state: 'ready', error: null } as const;
const app = (id: string, fields: Partial<EnrichedApplicationRow> = {}) =>
  ({
    id,
    status: 'in_progress',
    grant_opportunity: { title: `Grant ${id}`, funder_name: `Funder ${id}`, deadline: null },
    ...fields,
  }) as EnrichedApplicationRow;

const APPLICATIONS = [
  app('writing', {
    updated_at: inDays(0),
    reminder_date: inDays(12).slice(0, 10),
    question_answers: { q1: 'Our mission', q2: '', q3: 'Who we serve' },
    amount_requested: 200_000,
  }),
  app('drafted', { updated_at: inDays(-3), phil_drafted_at: inDays(-3) }),
  app('found', { status: 'saved', reminder_date: inDays(5).slice(0, 10) }),
  app('won', { status: 'awarded' }),
];

const pageData = (overrides: Partial<GrantsPageData> = {}): GrantsPageData => ({
  nonprofitId: 'np-1',
  applications: APPLICATIONS,
  roster: [],
  milestones: [],
  library: { current: [], history: [] },
  viewer: { canSignOff: true },
  reads: { applications: READY, roster: READY, milestones: READY, library: READY },
  portfolio: { applications: APPLICATIONS } as PortfolioData,
  retry: vi.fn(),
  ...overrides,
});
const readsWith = (applications: GrantsRead) => ({ ...pageData().reads, applications });
const failedReads = readsWith({ state: 'failed', error: 'down' });

const STILL = { arranging: false, busy: null, handle: null, onNextSize: null, onCornerDown: null };
const SIZES = { '1x1': [1, 1], wide: [2, 1], tall: [1, 2], large: [2, 2] } as const;
function slotOf(
  module: CardModule,
  sizeClass: CardSizeClass,
  opts: { visibility?: 'full' | 'summary'; size?: CardSize } = {},
): CardSlot {
  const size = opts.size ?? cardSize(...SIZES[sizeClass]);
  const shown = {
    card: module.card,
    visibility: opts.visibility ?? ('full' as const),
    lifted: false,
  };
  return { ...shown, savedSize: size, size, sizeClass, controls: STILL };
}

type Link = GrantsCardLink | null;
function renderWith(ui: React.ReactElement, data = pageData(), link: Link = null) {
  const tree = (value: GrantsPageData, at: Link) => (
    <GrantsPageDataValue value={value}>
      <GrantsOpenLinkProvider link={at}>{ui}</GrantsOpenLinkProvider>
    </GrantsPageDataValue>
  );
  const view = render(tree(data, link));
  const rerenderWith = (next: GrantsPageData, at = link) => view.rerender(tree(next, at));
  return { ...view, rerenderWith };
}
const face = (
  m: CardModule,
  size: CardSizeClass,
  opts: {
    visibility?: 'full' | 'summary';
    cardSize?: CardSize;
    open?: (target?: CardPopupFilter) => void;
    stale?: boolean;
  } = {},
) => (
  <CardFace
    module={m}
    slot={slotOf(m, size, { visibility: opts.visibility, size: opts.cardSize })}
    open={opts.open}
    stale={opts.stale}
  />
);

describe('the pipeline group', () => {
  it('lists its three cards, each defined as pages.md says, in the grants group', () => {
    const span = (size: { colSpan: number; rowSpan: number }) => `${size.colSpan}x${size.rowSpan}`;
    const defined = PIPELINE_CARDS.map(({ card }) =>
      [card.key, card.title, card.group, card.minSize, card.maxSize, card.defaultSize]
        .map((part) => (typeof part === 'string' ? part : span(part)))
        .join(' | '),
    );
    expect(defined).toEqual([
      'applications | Pipeline | grants | 2x1 | 4x2 | 4x1',
      'matches | Saved matches | grants | 1x1 | 2x2 | 1x1',
      'draft | Application in progress | grants | 1x1 | 2x2 | 1x2',
    ]);
  });

  it('reads each card state from the page: loading, could not load with retry, empty, ready', () => {
    const retry = vi.fn();
    const state = (module: CardModule, data: GrantsPageData) =>
      renderHook(() => module.useCardState(), {
        wrapper: ({ children }) => (
          <GrantsPageDataValue value={data}>{children}</GrantsPageDataValue>
        ),
      }).result.current;
    const loading = pageData({ reads: readsWith({ state: 'loading', error: null }) });
    const none = pageData({ applications: [] });
    const empty = ['No applications yet', 'No saved matches', 'Nothing in progress'];
    PIPELINE_CARDS.forEach((module, index) => {
      expect(state(module, loading)).toEqual({ status: 'loading' });
      const failed = state(module, pageData({ reads: failedReads, retry }));
      if (failed.status === 'error') failed.retry();
      const current = state(module, none);
      expect(current.status).toBe('empty');
      if (current.status === 'empty') {
        expect(`${current.title} ${current.message}`).toContain(empty[index]);
        expect(current.action.label.length).toBeGreaterThan(0);
      }
      expect(state(module, pageData())).toEqual({ status: 'ready' });
    });
    expect(retry).toHaveBeenCalledTimes(3);
  });
});

describe('the Pipeline card', () => {
  it('draws the pipeline stencil across 4x1, 4x2, 1x1, and summary, and opens a stage filter', () => {
    const openFace = vi.fn();
    const { unmount } = renderWith(
      face(applicationsCard, 'wide', { cardSize: cardSize(4, 1), open: openFace }),
    );
    const list = within(screen.getByRole('list', { name: /asked across 1 of 2 applications/ }));
    expect(list.getAllByRole('listitem')).toHaveLength(5);
    expect(list.getByText('Green light')).toBeInTheDocument();
    expect(list.getByText(usd(200_000))).toBeInTheDocument();
    expect(
      screen.getByText(/asked across 1 of 2 applications under way\. Won 1 of 1 decided\./),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Write/ }));
    expect(openFace).toHaveBeenCalledWith({ category: 'write' });
    unmount();

    const largeView = renderWith(
      face(applicationsCard, 'large', { cardSize: cardSize(4, 2), open: openFace }),
    );
    expect(screen.getByRole('button', { name: 'Open pipeline' })).toBeInTheDocument();
    largeView.unmount();

    const oneByOne = renderWith(face(applicationsCard, '1x1'));
    expect(screen.getByText('Requirements')).toBeInTheDocument();
    expect(screen.queryByText(/Won 1 of 1 decided\./)).toBeNull();
    oneByOne.unmount();

    renderWith(
      face(applicationsCard, 'wide', {
        cardSize: cardSize(4, 1),
        visibility: 'summary',
        open: openFace,
      }),
    );
    expect(screen.queryByRole('button', { name: /Write/ })).toBeNull();
    expect(screen.getByText('Write')).toBeInTheDocument();
  });

  it('declares the kanban-board expanded stencil and no legacy Popup', () => {
    expect(applicationsCard.expanded?.kind).toBe('kanban-board');
    expect(applicationsCard.expanded?.shape).toBe('wide');
    expect(applicationsCard.Popup).toBeUndefined();
  });
});

describe('the Saved matches card', () => {
  it('renders the actions stencil across 1x1, wide, and summary, and declares media-gallery expanded', () => {
    const openFace = vi.fn();
    const { unmount } = renderWith(face(matchesCard, '1x1', { open: openFace }));
    expect(screen.getByText('match')).toBeInTheDocument();
    expect(screen.getByText('Grant found')).toBeInTheDocument();
    expect(screen.getByText('5 days left')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Grant found/ }));
    expect(openFace).toHaveBeenCalledWith({ item: 'found' });
    unmount();

    const summaryView = renderWith(face(matchesCard, 'wide', { visibility: 'summary' }));
    expect(screen.getByText('Totals only.')).toBeInTheDocument();
    expect(screen.queryByText('Grant found')).toBeNull();
    summaryView.unmount();

    expect(matchesCard.expanded?.kind).toBe('media-gallery');
    expect(matchesCard.expanded?.shape).toBe('wide');
    expect(matchesCard.Popup).toBeUndefined();
  });
});

describe('the Application in progress card', () => {
  it('shows plain section titles through the checklist stencil, redacts at summary, and declares creator-studio expanded', () => {
    const open = vi.fn();
    const { unmount } = renderWith(face(draftCard, 'tall', { open }));
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText('of 3 done')).toBeInTheDocument();
    expect(screen.getByText('Section 1')).toBeInTheDocument();
    expect(screen.queryByText('Section 1 (q1)')).toBeNull();
    expect(screen.getByText('Needs answer')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open draft' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Section 1/ }));
    expect(open).toHaveBeenCalledWith({ item: 'q1' });
    unmount();

    const summaryView = renderWith(face(draftCard, 'tall', { visibility: 'summary' }));
    expect(screen.getByText('Totals only.')).toBeInTheDocument();
    expect(screen.queryByText('Section 1')).toBeNull();
    expect(screen.queryByText('Grant writing')).toBeNull();
    summaryView.unmount();

    const canonicalApps = [
      app('writing', {
        updated_at: inDays(0),
        question_answers: {
          statement_of_need: { content: 'Serving 420 households', status: 'drafting' },
          q_need: '',
        },
      }),
    ];
    const canonicalView = renderWith(
      face(draftCard, 'tall'),
      pageData({ applications: canonicalApps }),
    );
    expect(screen.getByText('Statement of Need')).toBeInTheDocument();
    expect(screen.getByText('Need')).toBeInTheDocument();
    canonicalView.unmount();

    expect(draftCard.expanded?.kind).toBe('creator-studio');
    expect(draftCard.expanded?.shape).toBe('wide');
    expect(draftCard.Popup).toBeUndefined();
  });

  it('opens the application a link named on the face', () => {
    const link: GrantsCardLink = { card: 'draft', applicationId: 'drafted', stage: 'review' };
    renderWith(face(draftCard, '1x1'), pageData(), link);
    expect(screen.getByText(/No sections on record yet for Grant drafted/)).toBeInTheDocument();
  });
});
