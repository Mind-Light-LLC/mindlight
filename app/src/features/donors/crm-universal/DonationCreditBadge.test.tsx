// @vitest-environment jsdom
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { DonationCreditBadge } from './DonationCreditBadge';

afterEach(cleanup);

describe('DonationCreditBadge', () => {
  it('renders hard credit with tabular amount and human-readable reason', () => {
    render(
      <DonationCreditBadge creditType="hard" creditReason="direct" amount={1250} showAmount />,
    );
    expect(screen.getByText('Hard credit')).toBeTruthy();
    expect(screen.getByText(/Direct gift/)).toBeTruthy();
    expect(screen.getByText(/\$1,250\.00/)).toBeTruthy();
  });

  it('renders soft credit with employer match parent lineage badge and honest null amount', () => {
    render(
      <DonationCreditBadge
        creditType="soft"
        creditReason="employer_match"
        amount={null}
        matchParentDonationId="don-parent-1"
        showAmount
      />,
    );
    expect(screen.getByText('Soft credit')).toBeTruthy();
    expect(screen.getByText(/Employer match/)).toBeTruthy();
    expect(screen.getByText(/Not recorded/)).toBeTruthy();
    expect(screen.getByText('Matched gift')).toBeTruthy();
  });
});
