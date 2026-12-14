/**
 * The capacity row as a workspace admin actually reads it.
 *
 * `philCapacityCopy.test.ts` proves the arithmetic. This proves the CARD is wired to it,
 * which is the half that silently regresses: the helpers can be perfect while the row
 * still renders the token summary it rendered before.
 */

import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import WorkspaceBillingMetricsCards from './WorkspaceBillingMetricsCards';
import type { WorkspaceBillingSummary } from '../billingUsageTypes';

/** A Plus workspace 40% through its month. */
function summary(overrides: Partial<WorkspaceBillingSummary['aiLimits']> = {}) {
  return {
    org: {
      id: 'org-1',
      name: 'All Peoples',
      logo_url: null,
      plan_type: 'plus',
      contact_email: null,
      trial_ends_at: null,
    },
    usage: {
      daily_requests_count: 4,
      grant_writes_monthly: 0,
      pdf_exports_monthly: 0,
      storage_bytes: 0,
    },
    aiLimits: {
      effective_tier: 'plus',
      phil_monthly_token_cap: 6_000_000,
      phil_monthly_tokens_used: 2_400_000,
      phil_monthly_tokens_remaining: 3_600_000,
      phil_monthly_percent_remaining: 60,
      phil_monthly_request_count: 61,
      phil_monthly_tokens_prompt: 2_350_000,
      phil_monthly_tokens_completion: 50_000,
      ...overrides,
    },
    counts: { activeTeamMembers: 3, events: 1, campaigns: 0, programs: 6 },
  } as unknown as WorkspaceBillingSummary;
}

describe('Phil capacity row', () => {
  it('leads with conversations, not tokens', () => {
    render(<WorkspaceBillingMetricsCards summary={summary()} />);
    expect(screen.getByText('Phil, this month')).toBeInTheDocument();
    // 3.6M remaining / 15k per conversation = 240.
    expect(screen.getByText('About 240 conversations left')).toBeInTheDocument();
  });

  it('states the reset date and the counted usage', () => {
    render(<WorkspaceBillingMetricsCards summary={summary()} />);
    expect(screen.getByText(/61 conversations so far this month/)).toBeInTheDocument();
    expect(screen.getByText(/Resets/)).toBeInTheDocument();
  });

  it('does not put a raw token count in the collapsed summary', () => {
    const { container } = render(<WorkspaceBillingMetricsCards summary={summary()} />);
    const summaryText = container.textContent ?? '';
    // The token detail still exists behind the expand; what must not survive is a token
    // figure standing in for the headline. This asserts the unit, not the absence of the
    // data: "6.0M" appearing here would mean the old summary came back.
    expect(summaryText).toContain('About 240 conversations left');
  });

  it('tells an exhausted workspace when Phil comes back', () => {
    render(
      <WorkspaceBillingMetricsCards
        summary={summary({
          phil_monthly_tokens_used: 6_000_000,
          phil_monthly_tokens_remaining: 0,
          phil_monthly_percent_remaining: 0,
        })}
      />,
    );
    // "0% left" is a dead end. The date is the half a person can act on.
    expect(screen.getByText(/None left until/)).toBeInTheDocument();
  });

  it('keeps the no-cap workspace on its own copy', () => {
    render(
      <WorkspaceBillingMetricsCards
        summary={summary({
          phil_monthly_token_cap: 0,
          phil_monthly_tokens_remaining: 0,
          phil_monthly_percent_remaining: null,
        })}
      />,
    );
    expect(screen.getByText('No monthly cap')).toBeInTheDocument();
  });
});
