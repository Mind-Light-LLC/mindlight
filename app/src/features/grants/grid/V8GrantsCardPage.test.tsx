import React, { Suspense } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useNavigationType, useSearchParams } from 'react-router';
import type { WorkspaceCardPageProps } from '@features/widgets';
import type { EnrichedApplicationRow, PortfolioData } from '../workspace-v2/hooks/usePortfolioData';
import type { GrantsPageData } from './data/GrantsPageDataProvider';

const workspace = vi.fn(() => ({ userRole: 'staff', isPlatformAdmin: false }));
const READY = { state: 'ready', error: null } as const;
const inDays = (d: number) => new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10);
const makePageData = (applications: EnrichedApplicationRow[] = []): GrantsPageData =>
  ({
    nonprofitId: 'np-1',
    applications,
    roster: [],
    milestones: [],
    library: { current: [], history: [] },
    viewer: { canSignOff: true },
    reads: { applications: READY, roster: READY, milestones: READY, library: READY },
    portfolio: { applications } as PortfolioData,
    retry: vi.fn(),
  }) as GrantsPageData;
const mockPageData = vi.fn<() => GrantsPageData>(() => makePageData());

vi.mock('@contexts/WorkspaceContext', () => ({ useWorkspace: () => workspace() }));
vi.mock('./data/GrantsPageDataProvider', () => ({
  GrantsPageDataProvider: (p: { nonprofitId: string; children: React.ReactNode }) => (
    <div data-testid="page-data" data-org={p.nonprofitId}>
      {p.children}
    </div>
  ),
  useGrantsPageData: () => mockPageData(),
}));
vi.mock('@features/widgets', async (importOriginal) => {
  const real = await importOriginal<typeof import('@features/widgets')>();
  const WorkspaceCardPage = (p: WorkspaceCardPageProps) => (
    <div
      data-testid="card-page"
      data-meta={`${p.registry.page}|${p.title ?? ''}|${p.subtitle ?? ''}|${p.freshnessLabel ?? ''}`}
      data-defaults={p.defaults.map(String).join(' ')}
      data-open={p.openCard ?? ''}
    >
      {p.brief}
      {p.headerTools}
      <button type="button" onClick={() => p.onOpenCardChange('approvals')}>
        Open
      </button>
      <button type="button" onClick={() => p.onOpenCardChange(null)}>
        Close
      </button>
      {p.onAskPhil ? (
        <button
          type="button"
          onClick={() => {
            const mod = p.registry.modules.get('deadlines');
            if (mod) p.onAskPhil?.(mod);
          }}
        >
          Ask Phil about this
        </button>
      ) : null}
      <LinkProbe />
    </div>
  );
  return { ...real, WorkspaceCardPage, createSavedCardLayoutStore: vi.fn(() => ({})) };
});

import { V8GrantsCardPage } from './V8GrantsCardPage';
import { useGrantsOpenLink } from './openLink';

function LinkProbe() {
  const l = useGrantsOpenLink();
  return <div data-testid="open-link" data-link={`${l.applicationId ?? ''}:${l.stage ?? ''}`} />;
}
function UrlProbe() {
  const [params] = useSearchParams();
  return <div data-testid="url-state" data-url={`${useNavigationType()}|${params.toString()}`} />;
}
const renderPage = (ui: React.ReactElement, url = '/?tab=grants') =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <UrlProbe />
      <Suspense fallback={null}>{ui}</Suspense>
    </MemoryRouter>,
  );
const page = () => screen.getByTestId('card-page');

beforeEach(() => {
  vi.clearAllMocks();
  workspace.mockReturnValue({ userRole: 'staff', isPlatformAdmin: false });
  mockPageData.mockReturnValue(makePageData());
});

describe('V8GrantsCardPage', () => {
  it('mounts WorkspaceCardPage with unified v8 header props and empty-state Phil brief', () => {
    renderPage(<V8GrantsCardPage nonprofitId="np-1" />);
    expect(screen.getByTestId('page-data')).toHaveAttribute('data-org', 'np-1');
    const meta = "grants|Grants|Every grant you're working, from first read to hearing back.|";
    expect(page()).toHaveAttribute('data-meta', meta);
    expect(page()).toHaveAttribute(
      'data-defaults',
      'deadlines draft approvals matches applications awards library',
    );
    const empty =
      'Upload a grant guideline or open a matched opportunity below, and Phil drafts each section from your record.';
    expect(screen.getByTestId('grants-phil-sentence')).toHaveTextContent(empty);
  });

  it('summarizes nearest upcoming deadline and saved matches deterministically in the Phil brief', () => {
    const opp = (title: string) => ({ title, funder_name: title, deadline: null });
    const a1 = {
      id: 'a1',
      status: 'in_progress',
      reminder_date: inDays(12),
      grant_opportunity: opp('Alder Creek Foundation'),
    };
    const a2 = { id: 'a2', status: 'saved', grant_opportunity: opp('Bayline Fund') };
    mockPageData.mockReturnValue(makePageData([a1, a2] as EnrichedApplicationRow[]));
    renderPage(<V8GrantsCardPage nonprofitId="np-1" />);
    const brief = screen.getByTestId('grants-phil-sentence');
    expect(brief).toHaveTextContent('Alder Creek Foundation is due in 12 days');
    expect(brief).toHaveTextContent('1 saved match to check for fit.');
  });

  it('syncs openCard with the URL card search parameter using REPLACE', () => {
    renderPage(<V8GrantsCardPage nonprofitId="np-1" />);
    fireEvent.click(screen.getByRole('button', { name: 'Open' }));
    expect(page()).toHaveAttribute('data-open', 'approvals');
    expect(screen.getByTestId('url-state')).toHaveAttribute(
      'data-url',
      'REPLACE|tab=grants&card=approvals',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(page()).toHaveAttribute('data-open', '');
    expect(screen.getByTestId('url-state')).toHaveAttribute('data-url', 'REPLACE|tab=grants');
  });

  it('follows lens and card bookmarks from ?tab=grants:<key> and routeTabId updates', () => {
    const ui = <V8GrantsCardPage nonprofitId="np-1" />;
    const { rerender } = renderPage(ui, '/?tab=grants:library');
    expect(page()).toHaveAttribute('data-open', 'library');
    rerender(
      <MemoryRouter initialEntries={['/?tab=grants']}>
        <V8GrantsCardPage nonprofitId="np-1" routeTabId="grants:awards" />
      </MemoryRouter>,
    );
    expect(page()).toHaveAttribute('data-open', 'awards');
    rerender(
      <MemoryRouter initialEntries={['/?tab=grants']}>
        <V8GrantsCardPage nonprofitId="np-1" routeTabId="grants:applications" />
      </MemoryRouter>,
    );
    expect(page()).toHaveAttribute('data-open', 'applications');
    rerender(
      <MemoryRouter initialEntries={['/?tab=grants']}>
        <V8GrantsCardPage nonprofitId="np-1" routeTabId="grants:discover" />
      </MemoryRouter>,
    );
    expect(page()).toHaveAttribute('data-open', 'matches');
    rerender(
      <MemoryRouter initialEntries={['/?tab=grants']}>
        <V8GrantsCardPage nonprofitId="np-1" routeTabId="grants:approvals" />
      </MemoryRouter>,
    );
    expect(page()).toHaveAttribute('data-open', 'approvals');
  });

  it('routes application deep links into the draft card with applicationId and stage', () => {
    const id = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
    renderPage(<V8GrantsCardPage nonprofitId="np-1" routeTabId={`grants:${id}:review`} />);
    expect(page()).toHaveAttribute('data-open', 'draft');
    expect(screen.getByTestId('open-link')).toHaveAttribute('data-link', `${id}:review`);
  });

  it('wires onAskPhil to open a grounded Grants brief in the Side Portal', () => {
    const events: CustomEvent[] = [];
    const listener = (event: Event) => events.push(event as CustomEvent);
    window.addEventListener('ml-open-side-portal', listener);
    try {
      renderPage(<V8GrantsCardPage nonprofitId="np-1" />, '/?tab=grants&card=deadlines');
      expect(page()).toHaveAttribute('data-open', 'deadlines');
      fireEvent.click(screen.getByRole('button', { name: 'Ask Phil about this' }));
      expect(page()).toHaveAttribute('data-open', '');
      expect(events).toHaveLength(1);
      expect(events[0].detail).toMatchObject({
        action: 'open',
        tab: 'live_draft',
        liveDraft: {
          domainLabel: 'Grants',
          accentHex: '#9b59b6',
          artifactKind: 'grant-section',
        },
      });
    } finally {
      window.removeEventListener('ml-open-side-portal', listener);
    }
  });

  it('navigates straight into the 7-stage GrantScreen (grants:<applicationId>) and clears open card param', () => {
    const opp = (title: string) => ({ title, funder_name: title, deadline: null });
    const a1 = {
      id: 'app-77',
      status: 'in_progress',
      reminder_date: inDays(5),
      grant_opportunity: opp('Oak Creek Foundation'),
    };
    mockPageData.mockReturnValue(makePageData([a1] as EnrichedApplicationRow[]));
    const onOpenGrant = vi.fn();
    const navEvents: CustomEvent[] = [];
    const onNav = (event: Event) => navEvents.push(event as CustomEvent);
    window.addEventListener('phil-ui-action', onNav);
    try {
      renderPage(
        <V8GrantsCardPage nonprofitId="np-1" onOpenGrant={onOpenGrant} />,
        '/?tab=grants&card=applications',
      );
      expect(page()).toHaveAttribute('data-open', 'applications');
      fireEvent.click(screen.getByTestId('grants-open-workspace-btn'));
      expect(onOpenGrant).toHaveBeenCalledWith('app-77', undefined);
      expect(screen.getByTestId('url-state')).toHaveAttribute(
        'data-url',
        'REPLACE|tab=grants%3Aapp-77',
      );
      expect(screen.getByTestId('open-link')).toHaveAttribute('data-link', 'app-77:');
      expect(navEvents).toHaveLength(1);
      expect(navEvents[0].detail).toMatchObject({
        action: { type: 'navigate_mode', modeKey: 'grants:app-77' },
      });
    } finally {
      window.removeEventListener('phil-ui-action', onNav);
    }
  });
});
