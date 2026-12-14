/**
 * Empty-org honesty guardrail.
 *
 * Renders the workspace surfaces that were painting another organization's
 * story, using a campaign and event list with nothing filled in. Fixture
 * copy (a city, a person's name, a draft Phil did not write) must not appear.
 *
 * Mounted here: campaigns (overview, case, quiet phase, timeline), events
 * (overview, collateral, attendance, ticketing), grants (Grant Guide), and the
 * Phil settings Data Honesty row. The event stage is covered by
 * EventStageScreen.test and by the source scan below. The connector catalog
 * is checked with them because any connect modal reads it. Other workspace
 * tabs are owned by parallel cells (layout, empty-card doors, pickers, connect
 * drawer, onboarding) and are not mounted here.
 */
import React from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CONNECTORS, resolveConnectorModalMeta } from './integrations/catalog';
import {
  CampaignsOverviewSection,
  CampaignsTimelinePanel,
  CampaignsViewHeader,
  CaseBuilder,
  QuietPhaseDashboard,
} from '@features/campaigns';
import {
  AttendanceSubsection,
  CollateralSubsection,
  OverviewSubsection,
  TicketingSubsection,
} from '@features/events';
import { PlaybooksPanel } from '@features/grants';
import { DataHonestySetting } from '@features/phil';

vi.mock('@api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@api')>()),
  listActiveGrantPlaybooks: vi.fn().mockResolvedValue([]),
}));

const FORBIDDEN = [
  'Oakland',
  'Maria Santos',
  'Phil drafted',
  'Ready to print',
  'Annual Gala and Benefit Auction',
  'Annual Gala & Benefit Auction',
  'Warm Meals',
  'Apex Capital',
  'Marcus Vance',
  'Sterling Family',
  'Giving Tuesday',
  'Cal Wellness',
  '2 corporate awards',
  'M. Chen',
  '5,412',
  'Mind Light Partner Foundation',
  '$60,000',
  '$18,400',
];

const OWNED_SOURCES = [
  'src/features/campaigns/components/CampaignsOverviewSection.tsx',
  'src/features/campaigns/components/campaignOverviewStory.tsx',
  'src/features/campaigns/components/CampaignsTimelinePanel.tsx',
  'src/features/campaigns/components/CampaignsViewHeader.tsx',
  'src/features/campaigns/CampaignsView.tsx',
  'src/features/campaigns/CaseBuilder.tsx',
  'src/features/campaigns/QuietPhaseDashboard.tsx',
  'src/features/events/tabs/OverviewSubsection.tsx',
  'src/features/events/tabs/TicketingSubsection.tsx',
  'src/features/events/tabs/AttendanceSubsection.tsx',
  'src/features/events/tabs/collateral/CollateralSubsection.tsx',
  'src/features/events/tabs/collateral/CanvaComposioCard.tsx',
  'src/features/events/tabs/collateral/AuctionPaddlesCard.tsx',
  'src/features/events/tabs/collateral/TableTentsCard.tsx',
  'src/features/events/tabs/collateral/PlacardsCard.tsx',
  'src/features/events/stage/EventStageScreen.tsx',
  'src/features/events/stage/StagePledgeFeed.tsx',
  'src/features/grants/workspace-v2/portfolio/playbooks/PlaybooksPanel.tsx',
  'src/features/grants/workspace-v2/portfolio/playbooks/grantGuideModel.ts',
  'src/config/integrations/catalog.ts',
  'src/config/integrations/rows/donors.ts',
  'src/config/integrations/rows/money.ts',
  'src/config/integrations/rows/fundraising.ts',
  'src/features/phil/components/PhilSettings.tsx',
];

const emptyCampaign = {
  id: 'c-empty',
  name: 'General appeal',
  goal: 0,
  raised: 0,
  status: 'draft',
  nonprofit_id: 'org-empty',
};

function expectHonest(node: HTMLElement) {
  const text = node.textContent ?? '';
  for (const phrase of FORBIDDEN) {
    expect(text, `fixture copy "${phrase}"`).not.toContain(phrase);
  }
}

describe('empty-org workspace honesty', () => {
  it('campaigns overview, case, quiet phase, and timeline stay on the empty record', () => {
    const header = render(
      <CampaignsViewHeader
        isDemoMode={false}
        isUnlimited={false}
        isFree
        activeCampaignsCount={0}
        maxCount={1}
        isAtLimit={false}
        canCreateCampaigns
        onNewCampaign={() => undefined}
        onUpgradeCampaignLimit={() => undefined}
        organizationName=""
      />,
    );
    expect(screen.getByText(/Organization name not set/)).toBeInTheDocument();
    expect(screen.getByText(/0 of 1 active campaigns/)).toBeInTheDocument();
    expectHonest(header.container);
    header.unmount();

    const overview = render(<CampaignsOverviewSection campaigns={[emptyCampaign]} />);
    expect(screen.getAllByText('General appeal').length).toBeGreaterThan(0);
    expect(screen.getByText(/No description is saved/)).toBeInTheDocument();
    expect(screen.getByText(/of \$0/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Write the case' })).toBeInTheDocument();
    expectHonest(overview.container);
    overview.unmount();

    const caseBuilder = render(
      <CaseBuilder campaign={emptyCampaign} campaigns={[emptyCampaign]} />,
    );
    expect(screen.getByText(/No case for support is saved yet/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Accept draft' })).not.toBeInTheDocument();
    expectHonest(caseBuilder.container);
    caseBuilder.unmount();

    const quiet = render(
      <QuietPhaseDashboard campaign={emptyCampaign} campaigns={[emptyCampaign]} pledges={[]} />,
    );
    expect(screen.getByText('Board giving is not recorded on this campaign.')).toBeInTheDocument();
    expect(screen.getByText('No case for support is saved yet.')).toBeInTheDocument();
    expect(screen.getByText(/No separate quiet-phase total is saved/)).toBeInTheDocument();
    expectHonest(quiet.container);
    quiet.unmount();

    const timeline = render(
      <CampaignsTimelinePanel
        campaigns={[emptyCampaign]}
        selectedCampaign={emptyCampaign}
        setSelectedCampaign={() => undefined}
        planType="free"
        canCreateCampaigns
        onNewCampaign={() => undefined}
      />,
    );
    expect(screen.getByText(/No start or end date is saved/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Move it' })).not.toBeInTheDocument();
    expectHonest(timeline.container);
  });

  it('events overview, collateral, attendance, and ticketing do not invent a gala', () => {
    const overview = render(
      <OverviewSubsection events={[]} rsvps={[]} tickets={[]} volunteers={[]} />,
    );
    expect(screen.getByText('No upcoming events scheduled')).toBeInTheDocument();
    expect(screen.queryByText(/Phil drafted/)).not.toBeInTheDocument();
    expectHonest(overview.container);
    overview.unmount();

    const collateral = render(<CollateralSubsection events={[]} />);
    expect(screen.getByText('No events yet')).toBeInTheDocument();
    expectHonest(collateral.container);
    collateral.unmount();

    const attendance = render(
      <AttendanceSubsection
        events={[{ id: 'ev-empty', title: 'Community dinner', event_date: '2099-05-01T18:00:00Z' }]}
        rsvps={[]}
      />,
    );
    expect(screen.getByText('No guests are recorded for this event.')).toBeInTheDocument();
    expectHonest(attendance.container);
    attendance.unmount();

    const tickets = render(
      <TicketingSubsection events={[]} tickets={[]} rsvps={[]} onGoToOverview={() => undefined} />,
    );
    expect(screen.getByText('No Events Yet')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Read it' })).not.toBeInTheDocument();
    expectHonest(tickets.container);
    tickets.unmount();
  });

  it('grant guide does not claim a corporate playbook was drafted', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const view = render(
      <QueryClientProvider client={client}>
        <PlaybooksPanel nonprofitId="org-empty" />
      </QueryClientProvider>,
    );
    expect(await screen.findByText('No guidance published yet')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Read it' })).not.toBeInTheDocument();
    expect(screen.getByText(/No sign-off rule is saved/)).toBeInTheDocument();
    expectHonest(view.container);
  });

  it('shows Data Honesty as locked on, with no switch', () => {
    const view = render(<DataHonestySetting />);
    expect(screen.getByText('Data Honesty')).toBeInTheDocument();
    expect(screen.getByRole('status', { name: 'Data Honesty is locked on' })).toHaveTextContent(
      'Locked on',
    );
    expect(screen.getByText(/This cannot be turned off/)).toBeInTheDocument();
    expect(view.container.querySelector('button')).toBeNull();
    expectHonest(view.container);
  });

  it('refuses invented connector preview totals for every catalog row', () => {
    for (const spec of CONNECTORS) {
      const meta = resolveConnectorModalMeta(spec);
      expect(meta.metrics).toEqual([]);
      expect(meta.recentItems).toEqual([]);
      const blob = JSON.stringify(meta);
      for (const phrase of FORBIDDEN) expect(blob).not.toContain(phrase);
    }
  });

  it('keeps the fixture strings out of the production sources these tabs render', () => {
    const bans = FORBIDDEN.filter((phrase) => phrase !== '$60,000' && phrase !== '$18,400');
    for (const relativePath of OWNED_SOURCES) {
      const source = readFileSync(join(process.cwd(), relativePath), 'utf8');
      for (const phrase of bans) {
        expect(source, `${relativePath} contains "${phrase}"`).not.toContain(phrase);
      }
    }
  });
});
