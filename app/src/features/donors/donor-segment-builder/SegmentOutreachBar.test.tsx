import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it } from 'vitest';
import {
  OPEN_SIDE_PORTAL_EVENT,
  type SidePortalEventDetail,
} from '../donor-reports/reportSidePortalBridge';
import { SegmentOutreachBar, buildSegmentDonorBrief } from './SegmentOutreachBar';

describe('SegmentOutreachBar', () => {
  it('builds donor briefs and dispatches segment outreach to Side Workspace', () => {
    const brief = buildSegmentDonorBrief(
      { id: 'd1', name: 'Ada Lovelace', email: 'ada@example.org', totalGiven: 900, giftCount: 3 },
      'Repeat Givers',
    );
    expect(brief.kind).toBe('donor_brief');
    expect(brief.fallbackBody).toContain('Repeat Givers');

    const events: SidePortalEventDetail[] = [];
    const onOpen = (e: Event) => events.push((e as CustomEvent<SidePortalEventDetail>).detail);
    window.addEventListener(OPEN_SIDE_PORTAL_EVENT, onOpen);
    try {
      render(
        <SegmentOutreachBar
          donors={[
            { id: 'd1', name: 'Ada', email: 'ada@example.org', totalGiven: 900, giftCount: 3 },
          ]}
          totalGiving={900}
          segmentLabel="Repeat Givers"
        />,
      );
      fireEvent.click(screen.getByTestId('segment-draft-outreach-btn'));
      expect(events).toHaveLength(1);
      expect(events[0].liveDraft.kind).toBe('segment_mailer');
      expect(events[0].liveDraft.recipients).toEqual([
        { name: 'Ada', email: 'ada@example.org', donorId: 'd1' },
      ]);
    } finally {
      window.removeEventListener(OPEN_SIDE_PORTAL_EVENT, onOpen);
    }
  });
});
