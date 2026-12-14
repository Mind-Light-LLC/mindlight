import React, { Suspense } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useNavigationType, useSearchParams } from 'react-router';
import type { WorkspaceCardPageProps } from '@features/widgets';

const workspace = vi.fn<() => Record<string, unknown>>(() => ({
  userRole: 'staff',
  isPlatformAdmin: false,
}));

vi.mock('@contexts/WorkspaceContext', () => ({ useWorkspace: () => workspace() }));
vi.mock('./data/GrantsPageDataProvider', () => ({
  GrantsPageDataProvider: ({
    nonprofitId,
    children,
  }: {
    nonprofitId: string;
    children: React.ReactNode;
  }) => (
    <div data-testid="page-data" data-org={nonprofitId}>
      {children}
    </div>
  ),
  useGrantsPageData: () => ({ nonprofitId: 'np-1' }),
}));
vi.mock('@features/widgets', async (importOriginal) => {
  const real = await importOriginal<typeof import('@features/widgets')>();
  const WorkspaceCardPage = (props: WorkspaceCardPageProps) => (
    <div
      data-testid="card-page"
      data-page={props.registry.page}
      data-cards={[...props.registry.catalog.keys()].join(' ')}
      data-defaults={props.defaults.map(String).join(' ')}
      data-org={props.orgKey ?? ''}
      data-tier={props.viewer.tier}
      data-role={props.viewer.role ?? ''}
      data-label={props.label}
      data-open={props.openCard ?? ''}
    >
      <button type="button" onClick={() => props.onOpenCardChange('approvals')}>
        Open approvals
      </button>
      <button type="button" onClick={() => props.onOpenCardChange(null)}>
        Close card
      </button>
      {props.onAskPhil ? (
        <button
          type="button"
          onClick={() => {
            const first = props.registry.modules.get('deadlines');
            if (first) props.onAskPhil?.(first);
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

import { createSavedCardLayoutStore } from '@features/widgets';
import { GrantsCardsHost } from './GrantsCardsHost';
import { deadlinesCard } from './cards/deadlines';
import { grantsCardRegistry } from './cardRegistry';
import { GrantsCardPage, useGrantsCardGrid } from './index';
import { useGrantsOpenLink } from './openLink';

function LinkProbe() {
  const link = useGrantsOpenLink();
  return (
    <div
      data-testid="open-link"
      data-application={link.applicationId ?? ''}
      data-stage={link.stage ?? ''}
    />
  );
}

function UrlProbe() {
  const [params] = useSearchParams();
  return (
    <>
      <div data-testid="search">{params.toString()}</div>
      <div data-testid="navigation-type">{useNavigationType()}</div>
    </>
  );
}

function renderPage(ui: React.ReactElement, url = '/?tab=grants') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <UrlProbe />
      <Suspense fallback={null}>{ui}</Suspense>
    </MemoryRouter>,
  );
}

const page = () => screen.getByTestId('card-page');

beforeEach(() => {
  vi.clearAllMocks();
});

describe('GrantsCardPage', () => {
  it('mounts the shell under the page data, with the registry, the seeds and the viewer', () => {
    renderPage(<GrantsCardPage nonprofitId="np-1" />);
    expect(screen.getByTestId('page-data')).toHaveAttribute('data-org', 'np-1');
    expect(page()).toHaveAttribute('data-page', 'grants');
    // The page's own registry, whichever cards have landed, its own two among them.
    const cards = [...grantsCardRegistry.catalog.keys()];
    expect(page()).toHaveAttribute('data-cards', cards.join(' '));
    expect(cards).toEqual(expect.arrayContaining(['deadlines', 'approvals']));
    expect(page()).toHaveAttribute(
      'data-defaults',
      'deadlines draft approvals matches applications awards library',
    );
    expect(page()).toHaveAttribute('data-org', 'np-1');
    expect(page()).toHaveAttribute('data-label', 'Grants cards');
    expect(page()).toHaveAttribute('data-tier', '4');
    expect(page()).toHaveAttribute('data-role', 'staff');
    expect(page()).toHaveAttribute('data-open', '');
    expect(createSavedCardLayoutStore).toHaveBeenCalledTimes(1);
  });

  it('reads the viewer from the workspace: leadership by role, a platform admin as tier 0', () => {
    workspace.mockReturnValue({ userRole: 'founder', isPlatformAdmin: false });
    const { unmount } = renderPage(<GrantsCardPage nonprofitId="np-1" />);
    expect(page()).toHaveAttribute('data-tier', '0');
    unmount();
    workspace.mockReturnValue({ userRole: 'none', isPlatformAdmin: true });
    renderPage(<GrantsCardPage nonprofitId="np-1" />);
    expect(page()).toHaveAttribute('data-tier', '0');
    expect(page()).toHaveAttribute('data-role', 'none');
  });

  it('keeps the open card in the card parameter, replacing rather than pushing', () => {
    renderPage(<GrantsCardPage nonprofitId="np-1" />);
    fireEvent.click(screen.getByRole('button', { name: 'Open approvals' }));
    expect(page()).toHaveAttribute('data-open', 'approvals');
    expect(screen.getByTestId('search')).toHaveTextContent('tab=grants&card=approvals');
    expect(screen.getByTestId('navigation-type')).toHaveTextContent('REPLACE');
    fireEvent.click(screen.getByRole('button', { name: 'Close card' }));
    expect(page()).toHaveAttribute('data-open', '');
    expect(screen.getByTestId('search')).toHaveTextContent('tab=grants');
  });

  it('opens the card a shared link names', () => {
    renderPage(<GrantsCardPage nonprofitId="np-1" />, '/?tab=grants&card=approvals');
    expect(page()).toHaveAttribute('data-open', 'approvals');
  });

  it('opens the card one of today’s addresses names, and follows a new one while open', () => {
    const { rerender } = renderPage(
      <GrantsCardPage nonprofitId="np-1" routeTabId="grants:approvals" />,
    );
    expect(page()).toHaveAttribute('data-open', 'approvals');
    rerender(
      <MemoryRouter initialEntries={['/?tab=grants']}>
        <UrlProbe />
        <GrantsCardPage nonprofitId="np-1" routeTabId="grants:library" />
      </MemoryRouter>,
    );
    expect(page()).toHaveAttribute('data-open', 'library');
  });

  it('sends an application link to the draft card, keeping the application and stage', () => {
    const id = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
    renderPage(<GrantsCardPage nonprofitId="np-1" routeTabId={`grants:${id}:review`} />);
    expect(page()).toHaveAttribute('data-open', 'draft');
    expect(screen.getByTestId('open-link')).toHaveAttribute('data-application', id);
    expect(screen.getByTestId('open-link')).toHaveAttribute('data-stage', 'review');
  });

  it('opens a grounded Grants brief in the Side Portal when Ask Phil about this is clicked', () => {
    const events: CustomEvent[] = [];
    const listener = (event: Event) => events.push(event as CustomEvent);
    window.addEventListener('ml-open-side-portal', listener);
    try {
      renderPage(<GrantsCardPage nonprofitId="np-1" />, '/?tab=grants&card=deadlines');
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
});

describe('useGrantsCardGrid', () => {
  it('returns true immediately for a resolved organization id without waiting on feature flags', () => {
    function Probe({ orgId }: { orgId: string | null | undefined }) {
      return <p>{useGrantsCardGrid(orgId) ? 'cards' : 'loading'}</p>;
    }
    const { rerender } = render(<Probe orgId="np-1" />);
    expect(screen.getByText('cards')).toBeInTheDocument();

    rerender(<Probe orgId="unclaimed-user-dashboard" />);
    expect(screen.getByText('loading')).toBeInTheDocument();

    rerender(<Probe orgId={null} />);
    expect(screen.getByText('loading')).toBeInTheDocument();

    rerender(<Probe orgId={undefined} />);
    expect(screen.getByText('loading')).toBeInTheDocument();

    rerender(<Probe orgId="" />);
    expect(screen.getByText('loading')).toBeInTheDocument();
  });
});

describe('GrantsCardsHost', () => {
  it('hands a borrowing page the Deadlines module under the Grants page data', async () => {
    const seen = vi.fn();
    render(
      <GrantsCardsHost nonprofitId="np-2">
        {(cards) => {
          seen(cards);
          return <p>{cards.deadlines.card.title}</p>;
        }}
      </GrantsCardsHost>,
    );
    await act(() => Promise.resolve());
    expect(screen.getByTestId('page-data')).toHaveAttribute('data-org', 'np-2');
    expect(screen.getByText('Deadlines')).toBeInTheDocument();
    expect(seen).toHaveBeenCalledWith({ deadlines: deadlinesCard });
  });
});
