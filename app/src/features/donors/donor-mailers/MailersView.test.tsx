import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { DonorSegment } from '@api';
import type { AttentionBuckets } from '../donor-attention/attentionSignals';
import {
  CLOSE_DONOR_CARD_POPUP_EVENT,
  OPEN_SIDE_PORTAL_EVENT,
  type OpenSidePortalLiveDraftDetail,
} from '../donor-attention/donorSidePortalBridge';
import type { MailerDonor } from './mailerModel';

interface MailerDataStub {
  donors: MailerDonor[];
  loading: boolean;
  segments: DonorSegment[];
  segmentsLoading: boolean;
  buckets: AttentionBuckets;
  fiscalYearStartMonth: number;
}

const { execute, mailerData } = vi.hoisted(() => ({
  execute: vi.fn(),
  mailerData: vi.fn<() => MailerDataStub>(),
}));

// The send path goes through assistantActions; stub it so nothing hits the network.
// The rest of the barrel stays real because shared UI imports constants from it.
vi.mock('@api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@api')>();
  return {
    ...actual,
    assistantActions: { execute },
    intelligenceApi: {
      ...actual.intelligenceApi,
      philV3TextTurn: vi.fn().mockResolvedValue({ envelope: null }),
    },
  };
});

// Keep the real donorsForAudience and labels; only the data hook is stubbed.
vi.mock('./useMailerData', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./useMailerData')>();
  return { ...actual, useMailerData: () => mailerData() };
});

import MailersView from './MailersView';

// Pinned clock: Sep 2026, so a May 2026 gift is LYBUNT for a July-June org
// (prior fiscal year) and current for a calendar org.
const NOW = new Date('2026-09-15T12:00:00Z');

const donor = (id: string, lastGift: string): MailerDonor => ({
  id,
  name: `Donor ${id}`,
  email: `${id}@x.org`,
  totalGiven: 250,
  giftCount: 1,
  lastGift,
});

const donors = [donor('cur', '2026-08-01'), donor('may', '2026-05-01'), donor('apr', '2026-04-10')];

const lybunt: DonorSegment = {
  id: 'seg-lybunt',
  nonprofit_id: 'np-1',
  name: 'LYBUNT',
  definition: { filters: { givingRecency: 'lybunt' }, count: 2 },
  created_by: null,
  created_at: '',
  updated_at: '',
};

function stubData(fiscalYearStartMonth: number): void {
  mailerData.mockReturnValue({
    donors,
    loading: false,
    segments: [lybunt],
    segmentsLoading: false,
    buckets: { thankYous: [], lapsing: [], newDonors: [] },
    fiscalYearStartMonth,
  });
}

function pickSegmentAndWrite(): void {
  fireEvent.click(screen.getByRole('button', { name: /Segment: LYBUNT/ }));
  fireEvent.change(screen.getByPlaceholderText('Thank you, {{first_name}}'), {
    target: { value: 'Thank you, {{first_name}}' },
  });
}

describe('MailersView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders the audience step from the hook data', () => {
    stubData(7);
    render(<MailersView donations={[]} nonprofitId="np-1" />);

    expect(screen.getByText('1 · Who is this for?')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /All donors/ })).toHaveTextContent('3 with email');
    expect(screen.getByRole('button', { name: /Segment: LYBUNT/ })).toHaveTextContent(
      '2 with email',
    );
    expect(screen.queryByText('2 · Write the message')).not.toBeInTheDocument();
  });

  it('threads a July fiscal year from the hook into the recipient count', () => {
    stubData(7);
    render(<MailersView donations={[]} nonprofitId="np-1" />);

    pickSegmentAndWrite();

    expect(screen.getByText('2 · Write the message')).toBeInTheDocument();
    expect(screen.getByText(/2 of 2 reachable donors selected/)).toBeInTheDocument();
    expect(execute).not.toHaveBeenCalled();
  });

  it('a calendar fiscal year from the hook leaves the same segment with no recipients', () => {
    stubData(1);
    render(<MailersView donations={[]} nonprofitId="np-1" />);

    expect(screen.getByRole('button', { name: /Segment: LYBUNT/ })).toHaveTextContent(
      '0 with email',
    );
    pickSegmentAndWrite();

    expect(screen.getByText(/0 of 0 reachable donors selected/)).toBeInTheDocument();
    expect(screen.getByText('No reachable recipients are selected.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Queue for approval/ })).toBeDisabled();
  });

  it('drafts merge-field outreach with Phil and opens the segment mailer in Side Workspace', async () => {
    stubData(7);
    const closedEvents: Event[] = [];
    const portalEvents: OpenSidePortalLiveDraftDetail[] = [];
    const onClosed = (e: Event) => closedEvents.push(e);
    const onPortal = (e: Event) =>
      portalEvents.push((e as CustomEvent<OpenSidePortalLiveDraftDetail>).detail);
    window.addEventListener(CLOSE_DONOR_CARD_POPUP_EVENT, onClosed);
    window.addEventListener(OPEN_SIDE_PORTAL_EVENT, onPortal);

    try {
      render(<MailersView donations={[]} nonprofitId="np-1" />);
      fireEvent.click(screen.getByRole('button', { name: /Segment: LYBUNT/ }));

      fireEvent.click(screen.getByTestId('mailer-draft-with-phil'));
      await waitFor(() => {
        expect(screen.getByText('3 · Review every note, then queue')).toBeInTheDocument();
      });

      fireEvent.click(screen.getByTestId('mailer-open-side-portal'));
      await waitFor(() => {
        expect(closedEvents).toHaveLength(1);
        expect(portalEvents[portalEvents.length - 1]).toMatchObject({
          action: 'open',
          tab: 'live_draft',
          backgroundOnly: false,
          liveDraft: {
            kind: 'segment_mailer',
            audienceLabel: 'Segment: LYBUNT',
          },
        });
      });
    } finally {
      window.removeEventListener(CLOSE_DONOR_CARD_POPUP_EVENT, onClosed);
      window.removeEventListener(OPEN_SIDE_PORTAL_EVENT, onPortal);
    }
  });
});
