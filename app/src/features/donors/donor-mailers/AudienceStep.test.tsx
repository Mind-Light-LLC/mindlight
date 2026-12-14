import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { DonorSegment } from '@api';
import type { AttentionBuckets, AttentionDonor } from '../donor-attention/attentionSignals';
import { AudienceStep } from './AudienceStep';
import type { MailerDonor } from './mailerModel';
import type { MailerAudience } from './useMailerData';

// Pinned clock: Sep 2026. A July-June org is in FY2027 (opened Jul 2026), so a
// May 2026 gift sits in the prior fiscal year (LYBUNT). A calendar org is still
// in 2026, so the same gift is current and never LYBUNT.
const NOW = new Date('2026-09-15T12:00:00Z');
const JULY = 7;

const donor = (id: string, lastGift: string | null, email: string | null): MailerDonor => ({
  id,
  name: `Donor ${id}`,
  email: email ?? undefined,
  totalGiven: 500,
  giftCount: 2,
  lastGift,
});

const gaveThisYear = donor('cur', '2026-08-01', 'cur@x.org');
const gaveLastYear = donor('last', '2026-05-01', 'last@x.org');
const gaveLastYearNoEmail = donor('quiet', '2026-04-10', null);
const donors = [gaveThisYear, gaveLastYear, gaveLastYearNoEmail];

const surfaced = (d: MailerDonor): AttentionDonor => ({
  ...d,
  daysSinceLastGift: null,
  readiness: null,
});

const buckets: AttentionBuckets = {
  thankYous: [surfaced(gaveThisYear)],
  lapsing: [surfaced(gaveLastYear), surfaced(gaveLastYearNoEmail)],
  newDonors: [],
};

const lybunt: DonorSegment = {
  id: 'seg-lybunt',
  nonprofit_id: 'np',
  name: 'LYBUNT',
  definition: { filters: { givingRecency: 'lybunt' }, count: 2 },
  created_by: null,
  created_at: '',
  updated_at: '',
};

function renderStep(
  fiscalYearStartMonth: number,
  onSelect: (audience: MailerAudience) => void = vi.fn(),
  segments: DonorSegment[] = [lybunt],
) {
  return render(
    <AudienceStep
      donors={donors}
      segments={segments}
      buckets={buckets}
      fiscalYearStartMonth={fiscalYearStartMonth}
      selected={null}
      onSelect={onSelect}
    />,
  );
}

const option = (name: RegExp) => screen.getByRole('button', { name });

describe('AudienceStep', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders every audience option with its honest reach', () => {
    renderStep(JULY);

    expect(option(/All donors/)).toHaveTextContent('2 with email · 1 unreachable (no email)');
    expect(option(/Gave recently/)).toHaveTextContent('1 with email');
    expect(option(/Going quiet/)).toHaveTextContent('1 with email · 1 unreachable (no email)');
    expect(option(/New donors/)).toHaveTextContent('0 with email');
    expect(option(/Segment: LYBUNT/)).toBeInTheDocument();
  });

  it('counts a saved LYBUNT segment against a July fiscal year', () => {
    renderStep(JULY);
    // Both May and April 2026 gifts fall in FY2026, the year that closed in June.
    expect(option(/Segment: LYBUNT/)).toHaveTextContent('1 with email · 1 unreachable (no email)');
  });

  it('counts the same LYBUNT segment as empty on a calendar fiscal year', () => {
    renderStep(1);
    // On a calendar year every 2026 gift is current, so no one is LYBUNT.
    const segment = option(/Segment: LYBUNT/);
    expect(segment).toHaveTextContent('0 with email');
    expect(segment).not.toHaveTextContent('unreachable');
  });

  it('calls onSelect with the clicked audience', () => {
    const onSelect = vi.fn<(audience: MailerAudience) => void>();
    renderStep(JULY, onSelect);

    fireEvent.click(option(/Segment: LYBUNT/));
    expect(onSelect).toHaveBeenLastCalledWith({ type: 'segment', segment: lybunt });

    fireEvent.click(option(/Going quiet/));
    expect(onSelect).toHaveBeenLastCalledWith({ type: 'bucket', bucket: 'lapsing' });

    fireEvent.click(option(/All donors/));
    expect(onSelect).toHaveBeenLastCalledWith({ type: 'all' });
    expect(onSelect).toHaveBeenCalledTimes(3);
  });

  it('shows the saved-segments hint when there are no segments', () => {
    renderStep(JULY, vi.fn(), []);
    expect(screen.queryByRole('button', { name: /Segment:/ })).not.toBeInTheDocument();
    expect(screen.getByText(/Segments you save in People/)).toBeInTheDocument();
  });
});
