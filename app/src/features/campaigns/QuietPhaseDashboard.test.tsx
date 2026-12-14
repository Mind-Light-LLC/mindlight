/**
 * The wiring half of T080. `leadGift.test.ts` proves the attribution rule; this
 * proves the rule is actually what the tile renders, against pledge rows in the
 * shape `public.pledges` really returns (snake_case `total_amount`, not the
 * `totalAmount` the deleted mock component used).
 *
 * The regression it exists to catch is a caller handing this component a
 * literal empty list again, which is what shipped: the tile read `pledges={[]}`
 * and printed a confident $0 lead gift to every org running a capital campaign.
 */
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { cleanup, render, screen, fireEvent } from '@testing-library/react';
import QuietPhaseDashboard from './QuietPhaseDashboard';
import { CampaignsOverviewSection } from './components/CampaignsOverviewSection';
import CaseBuilder from './CaseBuilder';
import { CampaignsTimelinePanel } from './components/CampaignsTimelinePanel';

vi.mock('@components/ui/AlertDialog', () => ({
  useAlertDialog: () => vi.fn(),
}));

const campaign = { id: 'c1', name: 'Building Fund', goal: 1000000, raised: 250000 };

/** A pledge row in the shape `listDonorPledges` returns it. */
const row = (over = {}) => ({
  id: 'p1',
  total_amount: 250000,
  status: 'active',
  campaign: 'Building Fund',
  ...over,
});

const renderDashboard = (props = {}) =>
  render(<QuietPhaseDashboard campaign={campaign} campaigns={[campaign]} {...props} />);

describe('QuietPhaseDashboard lead gift', () => {
  it('reads total_amount off a real pledge row and shows it as the lead gift', () => {
    // 300000 rather than the campaign's own 250000 raised, so a pass cannot
    // come from the TopBar's "raised to date" figure.
    renderDashboard({ pledges: [row({ total_amount: 300000 }), row({ id: 'p2' })] });

    expect(screen.getByText('$300K')).toBeInTheDocument();
    expect(screen.getByText('30% of goal · 2 pledges')).toBeInTheDocument();
  });

  it('says "None yet" rather than $0 when no pledge names this campaign', () => {
    renderDashboard({ pledges: [row({ campaign: 'Annual Fund' })] });

    expect(screen.getByText('None yet')).toBeInTheDocument();
    expect(screen.queryByText('$0')).not.toBeInTheDocument();
    // The checklist label legitimately says "(>20% of goal)"; what must be
    // absent is the tile's own "N% of goal · M pledges" measurement.
    expect(screen.queryByText(/% of goal ·/)).not.toBeInTheDocument();
  });

  it('counts the org pledges that name no campaign instead of claiming them', () => {
    renderDashboard({ pledges: [row({ campaign: null }), row({ id: 'p2', campaign: '' })] });

    expect(screen.getByText('None yet')).toBeInTheDocument();
    expect(screen.getByText('2 pledges name no campaign')).toBeInTheDocument();
  });

  it('holds while the pledge read is still in flight', () => {
    renderDashboard({ pledges: [], pledgesLoading: true });

    expect(screen.getByText('Reading pledges')).toBeInTheDocument();
    expect(screen.queryByText('No pledges recorded yet')).not.toBeInTheDocument();
  });

  it('says plainly when the org has recorded no pledges at all', () => {
    renderDashboard({ pledges: [] });

    expect(screen.getByText('No pledges recorded yet')).toBeInTheDocument();
  });

  it('ignores a cancelled pledge, however large', () => {
    renderDashboard({ pledges: [row({ total_amount: 900000, status: 'cancelled' })] });

    expect(screen.getByText('None yet')).toBeInTheDocument();
    expect(screen.queryByText('$900K')).not.toBeInTheDocument();
  });
});

describe('QuietPhaseDashboard fabricated stats', () => {
  it('no longer ships the invented outreach numbers', () => {
    renderDashboard({ pledges: [] });

    expect(screen.queryByText('5 meetings set')).not.toBeInTheDocument();
    expect(screen.queryByText('Active')).not.toBeInTheDocument();
    // Board 77 checklist rows render without fabricated outreach numbers.
    expect(screen.getByText('Lead gifts')).toBeInTheDocument();
  });

  it('does not print 0% board participation from a field no table carries', () => {
    renderDashboard({ pledges: [] });

    expect(screen.queryByText('0%')).not.toBeInTheDocument();
    expect(screen.queryByText('Participation')).not.toBeInTheDocument();
  });

  it('shows a board figure when the campaign genuinely carries one', () => {
    renderDashboard({
      campaign: { ...campaign, boardParticipation: 0.8 },
      campaigns: [{ ...campaign, boardParticipation: 0.8 }],
      pledges: [],
    });

    expect(screen.getByText('80%')).toBeInTheDocument();
    expect(screen.getByText('Participation')).toBeInTheDocument();
  });
});

/**
 * The wiring half of T081. `prospects.test.ts` proves the reading rule; these
 * prove the tile renders it, and that the caller passing nothing is what the
 * component actually receives today.
 */
describe('QuietPhaseDashboard prospects', () => {
  it('does not print a measured 0 identified when nothing records prospects', () => {
    renderDashboard({ pledges: [] });

    expect(screen.queryByText('0 Solicited')).not.toBeInTheDocument();
    expect(screen.queryByText('0 solicited')).not.toBeInTheDocument();
  });

  it('renders the quiet phase, overview, case, and timeline from the campaign record', () => {
    renderDashboard({ pledges: [] });
    expect(
      screen.getByText('QUIET PHASE · WHAT MUST BE TRUE BEFORE IT GOES PUBLIC'),
    ).toBeInTheDocument();
    expect(screen.getByText('Hold in quiet phase')).toBeInTheDocument();
    expect(screen.queryByText(/7 of 9 board members/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Ready to print/)).not.toBeInTheDocument();

    const onOpenTab = vi.fn();
    render(
      <CampaignsOverviewSection
        campaigns={[{ id: '1', name: 'Winter Appeal 2026', goal: 60000, raised: 18400 }]}
        onOpenTab={onOpenTab}
      />,
    );
    expect(
      screen.getByText('of $60,000 · 31 percent · Gift count not recorded'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/East Oakland/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Write the case' }));
    expect(onOpenTab).toHaveBeenCalledWith('case-builder');

    cleanup();
    render(
      <CampaignsOverviewSection
        campaigns={[{ id: '2', name: 'Spring appeal', goal: 0, raised: 0 }]}
      />,
    );
    expect(screen.getByText('of $0 · Gift count not recorded')).toBeInTheDocument();
    expect(screen.queryByText(/\$60,000/)).not.toBeInTheDocument();
    expect(screen.queryByText(/\$18,400/)).not.toBeInTheDocument();

    cleanup();
    render(<CaseBuilder campaign={campaign} campaigns={[campaign]} />);
    expect(screen.getByText('CASE FOR SUPPORT')).toBeInTheDocument();
    expect(screen.getByText(/No case for support is saved yet/)).toBeInTheDocument();
    expect(screen.queryByText('Accept draft')).not.toBeInTheDocument();
    expect(screen.queryByText(/Maria Santos/)).not.toBeInTheDocument();

    cleanup();
    render(
      <CampaignsTimelinePanel
        campaigns={[campaign]}
        selectedCampaign={campaign}
        setSelectedCampaign={vi.fn()}
        planType="pro"
        canCreateCampaigns={true}
        onNewCampaign={vi.fn()}
      />,
    );
    expect(screen.getByText('TIMELINE · DATES ON THIS CAMPAIGN')).toBeInTheDocument();
    expect(screen.getByText(/No start or end date is saved/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Move it' })).not.toBeInTheDocument();
  });
});
