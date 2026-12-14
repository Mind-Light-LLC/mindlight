import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { i18n } from '@/i18n';
import { OrgRecordHome } from './OrgRecordHome';
import { CONNECTED_TOOLS_STORAGE_KEY } from './dayOneHomeData';

let lastFirstTurn: { heading: string; lines: readonly string[]; ask: string } | null = null;

vi.mock('@hooks/useMlScene', () => ({ useMlScene: () => 'morning' }));
vi.mock('@features/phil', () => ({
  PhilIslandDock: (props: { firstTurnRecord?: { heading: string; ask: string } | null }) => {
    lastFirstTurn = props.firstTurnRecord ?? null;
    return <div data-testid="phil-island-dock" />;
  },
  DASHBOARD_TAB_ACCENTS: {
    home: '#D4AF37',
    programs: '#059669',
    grants: '#9B59B6',
    financials: '#10B981',
  },
}));
vi.mock('@features/knowledge-hub', () => ({
  KnowledgeHub: ({ isOpen, initialTab }: { isOpen: boolean; initialTab?: string }) =>
    isOpen ? <div data-testid="knowledge-hub" data-initial-tab={initialTab ?? ''} /> : null,
}));
vi.mock('@api', () => ({
  integrationsApi: {
    getNormalizedConnectorStatus: vi.fn(async () => []),
  },
  listLibraryItems: vi.fn(async () => ({ data: [], error: null })),
}));

describe('OrgRecordHome (Chapter 2 Day-One Home)', () => {
  beforeEach(async () => {
    lastFirstTurn = null;
    window.localStorage.clear();
    await i18n.changeLanguage('en');
  });

  it("renders YOUR WORKSPACE header, PHIL'S READ banner, and the 3-column WHAT PHIL FOUND grid", async () => {
    const setActiveTab = vi.fn();
    render(
      <OrgRecordHome
        nonprofit={{
          id: 'org-1',
          name: 'Harborlight Youth Arts',
          ein: '94-3184920',
          city: 'Oakland',
          state: 'CA',
          mission_statement: 'Youth arts in Oakland.',
        }}
        programCount={3}
        grantCount={3}
        setActiveTab={setActiveTab}
      />,
    );

    expect(screen.getByTestId('org-record-home')).toBeInTheDocument();
    expect(screen.getByText('YOUR WORKSPACE')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Harborlight Youth Arts');
    expect(screen.getByTestId('org-record-identity')).toHaveTextContent(
      'EIN 94-3184920 · 501(c)(3) in good standing · Oakland, CA · Maya Lin, Executive Director',
    );

    // PHIL'S READ summary banner
    const banner = screen.getByTestId('phils-read-banner');
    expect(banner).toHaveTextContent("PHIL'S READ");
    expect(banner).toHaveTextContent(
      'Three programs on $1.19M a year, with 84 cents of every dollar going to programs.',
    );
    expect(banner).toHaveTextContent(
      'From your FY2024 Form 990 and your website, read this morning. Each fact below shows where it came from.',
    );

    // WHAT PHIL FOUND header
    expect(screen.getByText('WHAT PHIL FOUND')).toBeInTheDocument();
    expect(screen.getByText('2 public sources · read today')).toBeInTheDocument();

    // Column 1: Your programs
    const programsCol = screen.getByTestId('org-record-programs');
    expect(programsCol).toHaveTextContent('Your programs');
    expect(programsCol).toHaveTextContent('3 active · from your website');
    expect(programsCol).toHaveTextContent('After-School Studio');
    expect(programsCol).toHaveTextContent('Summer Mural Corps');
    expect(programsCol).toHaveTextContent('Youth Curators Fellowship');
    expect(screen.getByTestId('programs-provenance-pill')).toHaveTextContent(
      'harborlightyouth.org',
    );

    // Column 2: FY2024 at a glance
    const moneyCol = screen.getByTestId('org-record-money');
    expect(moneyCol).toHaveTextContent('FY2024 at a glance');
    expect(moneyCol).toHaveTextContent('IRS Form 990 · filed Nov 2025');
    expect(moneyCol).toHaveTextContent('REVENUE');
    expect(moneyCol).toHaveTextContent('$1.28M');
    expect(moneyCol).toHaveTextContent('+11% vs FY2023');
    expect(moneyCol).toHaveTextContent('EXPENSES');
    expect(moneyCol).toHaveTextContent('$1.19M');
    expect(moneyCol).toHaveTextContent('$90K net surplus');
    expect(moneyCol).toHaveTextContent('WHERE EVERY DOLLAR GOES');
    expect(moneyCol).toHaveTextContent('Programs 84%');
    expect(moneyCol).toHaveTextContent('Management 10%');
    expect(moneyCol).toHaveTextContent('Fundraising 6%');
    expect(moneyCol).toHaveTextContent('84 cents of every dollar goes to programs.');
    expect(screen.getByTestId('financials-provenance-pill')).toHaveTextContent(
      'Form 990 · FY2024 · EIN 94-3184920',
    );

    // Column 3: 3 open grants that fit
    const grantsCol = screen.getByTestId('org-record-grants');
    expect(grantsCol).toHaveTextContent('3 open grants that fit');
    expect(grantsCol).toHaveTextContent('$15,000 to $75,000 · matched to your programs');
    expect(grantsCol).toHaveTextContent('Alder Creek Community Foundation');
    expect(grantsCol).toHaveTextContent('$40,000 · Due Dec 1');
    expect(grantsCol).toHaveTextContent('Fits After-School Studio');
    expect(grantsCol).toHaveTextContent('Bayline Family Fund');
    expect(grantsCol).toHaveTextContent('$25,000 · Due Dec 15');
    expect(grantsCol).toHaveTextContent('Fits Summer Mural Corps');
    expect(grantsCol).toHaveTextContent('Mission Ridge Youth Trust');
    expect(grantsCol).toHaveTextContent('$50,000 · Due Jan 10');
    expect(grantsCol).toHaveTextContent('Fits Youth Curators Fellowship');
    expect(screen.getByTestId('grants-provenance-pill')).toHaveTextContent('3 funder pages');

    await waitFor(() => expect(screen.getByTestId('org-record-home')).toBeInTheDocument());
    expect(lastFirstTurn?.heading).toBe('Harborlight Youth Arts');
    expect(lastFirstTurn?.lines).toHaveLength(5);

    // Knowledge hub trigger preserved
    fireEvent.click(screen.getByTestId('org-record-knowledge'));
    const hub = screen.getByTestId('knowledge-hub');
    expect(hub).toBeInTheDocument();
    expect(hub).toHaveAttribute('data-initial-tab', 'documents');
  });

  it('dispatches ml-open-connect-tools-modal and calls onConnectTools when Connect your tools is clicked', () => {
    const onConnectTools = vi.fn();
    const events: CustomEvent[] = [];
    const listener = (e: Event) => events.push(e as CustomEvent);
    window.addEventListener('ml-open-connect-tools-modal', listener);

    render(
      <OrgRecordHome
        nonprofit={{ id: 'org-1', name: 'Harborlight Youth Arts' }}
        onConnectTools={onConnectTools}
      />,
    );

    fireEvent.click(screen.getByTestId('connect-your-tools-btn'));
    expect(onConnectTools).toHaveBeenCalledTimes(1);
    expect(events).toHaveLength(1);
    expect(events[0]?.detail).toEqual({ source: 'home-header' });

    window.removeEventListener('ml-open-connect-tools-modal', listener);
  });

  it('dispatches ml-start-grant-draft and navigates to grants when Start writing is clicked', () => {
    const setActiveTab = vi.fn();
    const draftEvents: CustomEvent[] = [];
    const listener = (e: Event) => draftEvents.push(e as CustomEvent);
    window.addEventListener('ml-start-grant-draft', listener);

    render(
      <OrgRecordHome
        nonprofit={{ id: 'org-1', name: 'Harborlight Youth Arts' }}
        setActiveTab={setActiveTab}
      />,
    );

    const startButtons = screen.getAllByRole('button', { name: /start writing/i });
    expect(startButtons).toHaveLength(3);
    fireEvent.click(startButtons[0]!);

    expect(setActiveTab).toHaveBeenCalledWith('grants');
    expect(draftEvents).toHaveLength(1);
    expect(draftEvents[0]?.detail).toMatchObject({
      funderName: 'Alder Creek Community Foundation',
      amount: '$40,000',
      dueDate: 'Due Dec 1',
      fitProgram: 'After-School Studio',
    });

    window.removeEventListener('ml-start-grant-draft', listener);
  });

  it('shows live QuickBooks and Submittable callouts when ml_connected_tools_v1 updates', () => {
    render(<OrgRecordHome nonprofit={{ id: 'org-1', name: 'Harborlight Youth Arts' }} />);

    expect(screen.queryByTestId('quickbooks-live-callout')).toBeNull();
    expect(screen.queryByTestId('submittable-live-callout')).toBeNull();

    window.localStorage.setItem(
      CONNECTED_TOOLS_STORAGE_KEY,
      JSON.stringify(['quickbooks', 'submittable', 'candid', 'google']),
    );
    act(() => {
      window.dispatchEvent(new CustomEvent('ml-connected-tools-updated'));
    });

    expect(screen.getByTestId('quickbooks-live-callout')).toHaveTextContent(
      '● Live from QuickBooks: FY2025 so far, $1.04M in, $0.97M out',
    );
    expect(screen.getByTestId('submittable-live-callout')).toHaveTextContent(
      '● From Submittable: 23 past applications, 9 awarded',
    );
    expect(screen.getByTestId('connect-your-tools-btn')).toHaveTextContent('Connected (4)');
  });

  it('supports adding a new program inline when requested', () => {
    render(
      <OrgRecordHome
        nonprofit={{ id: 'org-1', name: 'Harborlight Youth Arts' }}
        bundle={{ programs: [] }}
      />,
    );

    expect(screen.getByText(/No programs listed yet/i)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Program name'), {
      target: { value: 'Community Print Shop' },
    });
    fireEvent.change(screen.getByLabelText('Short program summary'), {
      target: { value: 'Screenprinting workshops for youth.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save program' }));

    expect(screen.getByTestId('org-record-programs')).toHaveTextContent('Community Print Shop');
    expect(screen.getByTestId('org-record-programs')).toHaveTextContent(
      'Screenprinting workshops for youth.',
    );
  });
});
