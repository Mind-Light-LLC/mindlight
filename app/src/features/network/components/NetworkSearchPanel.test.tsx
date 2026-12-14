import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { NetworkSearchPanel, type NetworkSearchResultItem } from './NetworkSearchPanel';

const SAMPLE_RESULTS: NetworkSearchResultItem[] = [
  {
    id: 'org-1',
    name: 'Bay Area Youth Collective',
    stakeholderKind: 'nonprofit',
    sourceTier: 'on_platform',
    onPlatformVerified: true,
    location: 'Oakland, CA',
    ein: '94-1234567',
    summary: 'After-school STEM and mentorship for East Bay teens.',
  },
  {
    id: 'org-2',
    name: 'Pacific Coast Community Foundation',
    stakeholderKind: 'foundation',
    sourceTier: 'directory_990',
    onPlatformVerified: false,
    location: 'San Francisco, CA',
    ein: '94-7654321',
    summary: 'Funds youth equity and housing resilience across California.',
  },
  {
    id: 'org-3',
    name: 'Redwood Civic Partners',
    stakeholderKind: 'corporation',
    sourceTier: 'web_enrichment',
    onPlatformVerified: false,
    location: 'San Jose, CA',
    summary: 'Corporate community sponsorships and employee volunteer grants.',
  },
];

describe('NetworkSearchPanel', () => {
  it('renders all 3 source tiers and triggers Request Data Room vs Send Warm Intro', () => {
    const onRequestDataRoom = vi.fn();
    const onSendWarmIntro = vi.fn();

    render(
      <NetworkSearchPanel
        results={SAMPLE_RESULTS}
        onRequestDataRoom={onRequestDataRoom}
        onSendWarmIntro={onSendWarmIntro}
      />,
    );

    expect(screen.getByText('Verified on Mind Light')).toBeTruthy();
    expect(screen.getByText('IRS 990 / Scout')).toBeTruthy();
    expect(screen.getByText('Web')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Request Data Room' }));
    expect(onRequestDataRoom).toHaveBeenCalledWith(SAMPLE_RESULTS[0]);

    const warmIntroButtons = screen.getAllByRole('button', { name: 'Send Warm Intro' });
    expect(warmIntroButtons).toHaveLength(2);
    fireEvent.click(warmIntroButtons[0]);
    expect(onSendWarmIntro).toHaveBeenCalledWith(SAMPLE_RESULTS[1]);
  });

  it('filters by stakeholder pills, On-Platform Verified toggle, and query input', () => {
    const onSearchChange = vi.fn();

    render(
      <NetworkSearchPanel
        results={SAMPLE_RESULTS}
        onSearchChange={onSearchChange}
        onRequestDataRoom={vi.fn()}
        onSendWarmIntro={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Foundations' }));
    expect(screen.getByText('Pacific Coast Community Foundation')).toBeTruthy();
    expect(screen.queryByText('Bay Area Youth Collective')).toBeNull();
    expect(screen.queryByText('Redwood Civic Partners')).toBeNull();
    expect(onSearchChange).toHaveBeenLastCalledWith({
      query: '',
      stakeholder: 'foundation',
      verifiedOnly: false,
    });

    fireEvent.click(screen.getByRole('button', { name: 'All' }));
    fireEvent.click(screen.getByLabelText('On-Platform Verified'));
    expect(screen.getByText('Bay Area Youth Collective')).toBeTruthy();
    expect(screen.queryByText('Pacific Coast Community Foundation')).toBeNull();
    expect(onSearchChange).toHaveBeenLastCalledWith({
      query: '',
      stakeholder: 'all',
      verifiedOnly: true,
    });

    fireEvent.click(screen.getByLabelText('On-Platform Verified'));
    fireEvent.change(screen.getByLabelText('Search organizations'), {
      target: { value: 'Redwood' },
    });
    expect(screen.getByText('Redwood Civic Partners')).toBeTruthy();
    expect(screen.queryByText('Bay Area Youth Collective')).toBeNull();
  });

  it('renders empty, loading, and error states cleanly', () => {
    const onRetry = vi.fn();
    const { rerender } = render(
      <NetworkSearchPanel results={[]} onRequestDataRoom={vi.fn()} onSendWarmIntro={vi.fn()} />,
    );
    expect(screen.getByText('No matching organizations found.')).toBeTruthy();

    rerender(
      <NetworkSearchPanel
        results={[]}
        isLoading
        onRequestDataRoom={vi.fn()}
        onSendWarmIntro={vi.fn()}
      />,
    );
    expect(
      screen.getByText(
        'Searching Mind Light verified records, IRS 990 directory, and web sources...',
      ),
    ).toBeTruthy();

    rerender(
      <NetworkSearchPanel
        results={[]}
        errorMessage="Search service temporarily unavailable."
        onRetry={onRetry}
        onRequestDataRoom={vi.fn()}
        onSendWarmIntro={vi.fn()}
      />,
    );
    expect(screen.getByRole('alert').textContent).toContain(
      'Search service temporarily unavailable.',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
