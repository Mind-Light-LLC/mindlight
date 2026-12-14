import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { FederatedNonprofit } from '@lib/nonprofitFederatedSearch';
import NonprofitOrgSearchPanel from './NonprofitOrgSearchPanel';

const SAMPLE_ORG: FederatedNonprofit = {
  id: 'np-narika',
  name: 'Narika',
  ein: '943166798',
  city: 'Fremont',
  state: 'CA',
  address: '39155 Liberty St',
  zip: '94538',
  category: 'Human Services',
  description: 'Community support organization',
  logo_url: null,
  website_url: 'https://narika.org',
  owner_id: null,
  source: 'mindlight',
  is_verified: true,
  total_revenue: null,
  ntee_code: 'P20',
};

describe('NonprofitOrgSearchPanel', () => {
  it('switches claim/join modes, runs search, displays matches, and selects an organization', () => {
    const onModeChange = vi.fn();
    const onQueryChange = vi.fn();
    const onSearch = vi.fn((e: React.FormEvent) => e.preventDefault());
    const onSelectOrg = vi.fn();
    const onEnterManual = vi.fn();
    const onBack = vi.fn();

    render(
      <NonprofitOrgSearchPanel
        mode="claim"
        onModeChange={onModeChange}
        query="Narika"
        onQueryChange={onQueryChange}
        searching={false}
        results={[SAMPLE_ORG]}
        searchDone
        errorMessage={null}
        onSearch={onSearch}
        onSelectOrg={onSelectOrg}
        onEnterManual={onEnterManual}
        onBack={onBack}
      />,
    );

    expect(screen.getByTestId('nonprofit-mode-claim')).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(screen.getByTestId('nonprofit-mode-join'));
    expect(onModeChange).toHaveBeenCalledWith('join');

    fireEvent.change(screen.getByLabelText('Search nonprofit name or EIN'), {
      target: { value: '94-3166798' },
    });
    expect(onQueryChange).toHaveBeenCalledWith('94-3166798');

    fireEvent.click(screen.getByTestId('nonprofit-org-search-btn'));
    expect(onSearch).toHaveBeenCalledTimes(1);

    expect(screen.getByText('Narika')).toBeInTheDocument();
    expect(screen.getByText(/EIN 94-3166798/i)).toBeInTheDocument();
    expect(screen.getByText(/Fremont, CA/i)).toBeInTheDocument();
    expect(screen.getByText(/Verified/i)).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('select-org-np-narika'));
    expect(onSelectOrg).toHaveBeenCalledWith(SAMPLE_ORG);

    fireEvent.click(screen.getByTestId('nonprofit-continue-ein-claim-btn'));
    expect(onEnterManual).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Back/i }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('shows empty search guidance, busy label, and error banner when no results match', () => {
    render(
      <NonprofitOrgSearchPanel
        mode="join"
        onModeChange={vi.fn()}
        query="x"
        onQueryChange={vi.fn()}
        searching
        results={[]}
        searchDone
        errorMessage="Enter an organization name or EIN to search."
        onSearch={vi.fn()}
        onSelectOrg={vi.fn()}
        onEnterManual={vi.fn()}
      />,
    );

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Enter an organization name or EIN to search.',
    );
    expect(screen.getByTestId('nonprofit-org-search-btn')).toBeDisabled();
    expect(screen.getByTestId('nonprofit-org-search-btn')).toHaveTextContent('Searching...');
    expect(
      screen.getByText(
        'No exact match found. You can enter your organization details manually on the next step.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByTestId('nonprofit-continue-ein-claim-btn')).toHaveTextContent(
      'Continue to verify organization',
    );
  });
});
