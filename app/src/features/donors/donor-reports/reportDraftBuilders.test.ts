import { describe, expect, it } from 'vitest';
import {
  buildBandDonorBriefLiveDraft,
  buildBandStewardshipLiveDraft,
  buildCohortMailerLiveDraft,
  buildLapsedCheckInLiveDraft,
  buildStatementCoverLiveDraft,
  buildThankYouLiveDraft,
} from './reportDraftBuilders';

describe('reportDraftBuilders', () => {
  it('grounds thank-you and lapsed check-in payloads in recorded gift dates and totals', () => {
    const thankYou = buildThankYouLiveDraft({
      giftId: 'g9',
      donorName: 'Ada Lovelace',
      donorEmail: 'ada@example.org',
      donorId: 'c1',
      amount: 1200,
      date: '2026-09-14',
      designation: 'Arts Fund',
      donorYtdTotal: 1500,
      year: 2026,
      orgName: 'Lantern House',
    });
    expect(thankYou.kind).toBe('stewardship_note');
    expect(thankYou.stewardshipKind).toBe('thank_you');
    expect(thankYou.fallbackBody).toContain('$1,200');
    expect(thankYou.fallbackBody).toContain('Sep 14, 2026');
    expect(thankYou.fallbackBody).toContain('Arts Fund');

    const checkIn = buildLapsedCheckInLiveDraft({
      donorKey: 'bea@example.org',
      donorName: 'Bea Arthur',
      donorEmail: 'bea@example.org',
      lifetimeTotal: 850,
      giftCount: 3,
      lastGift: '2025-06-01',
      orgName: 'Lantern House',
    });
    expect(checkIn.stewardshipKind).toBe('check_in');
    expect(checkIn.fallbackBody).toContain('$850');
    expect(checkIn.fallbackBody).toContain('Jun 1, 2025');
  });

  it('builds band briefs, band notes, statement cover notes, and filtered cohort mailers', () => {
    const brief = buildBandDonorBriefLiveDraft({
      donorKey: 'ada@example.org',
      donorName: 'Ada Lovelace',
      donorEmail: 'ada@example.org',
      bandLabel: '$1,000 and up',
      bandTotal: 1500,
      bandGiftCount: 1,
      lifetimeTotal: 2200,
      lastGiftDate: '2026-11-02',
      year: 2026,
    });
    expect(brief.kind).toBe('donor_brief');
    expect(brief.citations[0]).toContain('$1,500');

    const note = buildBandStewardshipLiveDraft({
      donorKey: 'ada@example.org',
      donorName: 'Ada Lovelace',
      bandLabel: '$1,000 and up',
      bandTotal: 1500,
      bandGiftCount: 1,
      lifetimeTotal: 2200,
      lastGiftDate: '2026-11-02',
      year: 2026,
    });
    expect(note.kind).toBe('stewardship_note');

    const statementCover = buildStatementCoverLiveDraft({
      donorKey: 'ada@example.org',
      donorName: 'Ada Lovelace',
      donorEmail: 'ada@example.org',
      year: 2025,
      total: 700,
      giftCount: 2,
      orgName: 'Lantern House',
    });
    expect(statementCover.fallbackBody).toContain('full amount given');
    expect(statementCover.fallbackBody.toLowerCase()).not.toContain('tax deductible');

    const mailer = buildCohortMailerLiveDraft({
      id: 'cohort-1',
      title: 'Band update',
      audienceLabel: '$1,000 and up (2 donors)',
      subject: 'Thank you',
      donors: [
        { name: 'Ada', email: 'ada@example.org', donorId: 'd1' },
        { name: 'No Email', email: '' },
      ],
      totalGiving: 2500,
      contextLine: 'Thank you for your generosity.',
      promptGoal: 'Draft a band update.',
    });
    expect(mailer.kind).toBe('segment_mailer');
    expect(mailer.recipients).toEqual([{ name: 'Ada', email: 'ada@example.org', donorId: 'd1' }]);
  });
});
