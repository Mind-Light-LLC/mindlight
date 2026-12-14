import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import {
  CLOSE_DONOR_CARD_POPUP_EVENT,
  OPEN_SIDE_PORTAL_EVENT,
  type SidePortalEventDetail,
} from '../donor-reports/reportSidePortalBridge';
import { SegmentResultsTable, type SegmentDonor } from './SegmentResultsTable';

const donors: SegmentDonor[] = Array.from({ length: 60 }, (_, i) => ({
  id: `d-${i + 1}`,
  name: `Donor ${String(i + 1).padStart(2, '0')}`,
  email: i < 3 ? `donor${i + 1}@example.org` : undefined,
  totalGiven: (i + 1) * 100,
  giftCount: (i % 5) + 1,
  lastGift: `2026-${String((i % 12) + 1).padStart(2, '0')}-01T00:00:00Z`,
  sources: ['mindlight'],
  affinity: { score: 60 - i },
}));

const names = () => screen.getAllByText(/^Donor \d\d$/).map((el) => el.textContent);

describe('SegmentResultsTable', () => {
  it('pages at fifty instead of stopping at a hard slice', async () => {
    const user = userEvent.setup();
    render(<SegmentResultsTable donors={donors} />);
    expect(names()).toHaveLength(50);
    expect(screen.getByText('Showing 1 to 50 of 60 donors')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    expect(names()).toEqual(donors.slice(50).map((d) => d.name));
    expect(screen.queryByText(/Export CSV for full list/)).not.toBeInTheDocument();
  });

  it('sorts by total given from the header and reports it through aria-sort', async () => {
    const user = userEvent.setup();
    render(<SegmentResultsTable donors={donors} />);
    await user.click(screen.getByRole('button', { name: 'Total Given' }));
    expect(names()[0]).toBe('Donor 60');
    expect(screen.getByRole('columnheader', { name: 'Total Given' })).toHaveAttribute(
      'aria-sort',
      'descending',
    );
    // Risk is a band, not an order, so its header only labels.
    expect(screen.getByRole('columnheader', { name: 'Risk' })).not.toHaveAttribute('aria-sort');
  });

  it('keeps the empty row when nothing matches', () => {
    render(<SegmentResultsTable donors={[]} />);
    expect(screen.getByText('No donors match this segment criteria')).toBeInTheDocument();
    expect(screen.queryByTestId('segment-draft-outreach-btn')).not.toBeInTheDocument();
  });

  it('dispatches segment outreach mailer and individual briefs to Side Workspace', async () => {
    const user = userEvent.setup();
    const portalEvents: SidePortalEventDetail[] = [];
    let closedCount = 0;
    const onPortal = (e: Event) =>
      portalEvents.push((e as CustomEvent<SidePortalEventDetail>).detail);
    const onClosed = () => {
      closedCount += 1;
    };
    window.addEventListener(OPEN_SIDE_PORTAL_EVENT, onPortal);
    window.addEventListener(CLOSE_DONOR_CARD_POPUP_EVENT, onClosed);

    try {
      render(<SegmentResultsTable donors={donors.slice(0, 4)} segmentLabel="Major Prospects" />);
      await user.click(screen.getByTestId('segment-draft-outreach-btn'));
      expect(closedCount).toBe(1);
      expect(portalEvents).toHaveLength(1);
      expect(portalEvents[0].liveDraft.kind).toBe('segment_mailer');
      expect(portalEvents[0].liveDraft.audienceLabel).toBe('Major Prospects (4 donors)');
      expect(portalEvents[0].liveDraft.recipients).toHaveLength(3);

      await user.click(screen.getAllByTestId('segment-row-brief-btn')[0]);
      expect(closedCount).toBe(2);
      expect(portalEvents[1].liveDraft.kind).toBe('donor_brief');
      expect(portalEvents[1].liveDraft.donorName).toBe('Donor 01');
    } finally {
      window.removeEventListener(OPEN_SIDE_PORTAL_EVENT, onPortal);
      window.removeEventListener(CLOSE_DONOR_CARD_POPUP_EVENT, onClosed);
    }
  });
});
