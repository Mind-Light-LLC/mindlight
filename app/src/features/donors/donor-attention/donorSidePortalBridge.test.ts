// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import {
  CLOSE_DONOR_CARD_POPUP_EVENT,
  OPEN_SIDE_PORTAL_EVENT,
  buildDonorBriefPrompt,
  buildDonorCitations,
  buildDonorLiveDraftPayload,
  buildDonorStewardshipPrompt,
  buildGroundedBriefFallback,
  buildGroundedStewardshipFallback,
  donorHasRecordedGiving,
  pushDraftToSidePortal,
  type OpenSidePortalLiveDraftDetail,
} from './donorSidePortalBridge';

describe('donorSidePortalBridge', () => {
  it('builds grounded notes, call briefs, and citations strictly from recorded giving', () => {
    const donor = {
      id: 'd-10',
      name: 'Maya Lin',
      email: 'maya@example.org',
      totalGiven: 1800,
      giftCount: 3,
      firstGift: '2025-04-10',
      lastGift: '2026-11-01',
      latestUnthankedDonationId: 'gift-88',
      readiness: {
        kind: 'upgrade_ready',
        label: 'Quietly becoming major',
        reason: '3 gifts totaling $1,800',
      },
    };

    expect(donorHasRecordedGiving(donor)).toBe(true);
    expect(donorHasRecordedGiving({ name: 'Zero Gifts', totalGiven: 0, giftCount: 0 })).toBe(false);
    expect(buildGroundedStewardshipFallback({ name: 'Zero Gifts' }, 'thank_you')).toBe('');
    expect(buildGroundedBriefFallback({ name: 'Zero Gifts' })).toBe('');

    const thankYou = buildGroundedStewardshipFallback(donor, 'thank_you');
    expect(thankYou).toContain('Dear Maya');
    expect(thankYou).toContain('$1,800');

    const welcome = buildGroundedStewardshipFallback(donor, 'welcome');
    expect(welcome).toContain('welcome to our community');

    const checkIn = buildGroundedStewardshipFallback(donor, 'check_in');
    expect(checkIn).toContain('no ask in this note');

    const brief = buildGroundedBriefFallback(donor);
    expect(brief).toContain('Pre-call brief for Maya Lin');
    expect(brief).toContain('Quietly becoming major');

    const citations = buildDonorCitations(donor);
    expect(citations.some((c) => c.includes('3 recorded gifts totaling $1,800'))).toBe(true);
    expect(citations.some((c) => c.includes('gift-88'))).toBe(true);
  });

  it('hydrates 1:1 personal leadership notes referencing org, campaigns, programs, and prior touch', () => {
    const donor = {
      id: 'd-22',
      name: 'Marcus Chen',
      email: 'marcus@example.org',
      totalGiven: 2450,
      giftCount: 4,
      lastGift: '2026-10-18',
      campaigns: ['Winter Warmth Appeal', 'Youth Pantry Drive'],
    };
    const context = {
      orgName: 'All Peoples Community Center',
      senderName: 'Brandy Muniz',
      senderTitle: 'Executive Director',
      programNames: ['After-School Tutoring', 'Family Food Pantry'],
      priorTouchSummary: 'our conversation at the Fall Harvest Dinner',
    };

    const thankYou = buildGroundedStewardshipFallback(donor, 'thank_you', context);
    expect(thankYou).toContain('Dear Marcus,');
    expect(thankYou).toContain('Winter Warmth Appeal and Youth Pantry Drive');
    expect(thankYou).toContain('After-School Tutoring and Family Food Pantry');
    expect(thankYou).toContain('I also appreciated our conversation at the Fall Harvest Dinner.');
    expect(thankYou).toContain('Brandy Muniz\nExecutive Director, All Peoples Community Center');
    expect(thankYou).not.toMatch(/\[.*\]/);

    const welcome = buildGroundedStewardshipFallback(donor, 'welcome', context);
    expect(welcome).toContain('welcome to our community at All Peoples Community Center');
    expect(welcome).toContain('Brandy Muniz');

    const checkIn = buildGroundedStewardshipFallback(donor, 'check_in', context);
    expect(checkIn).toContain('I was thinking of you today');
    expect(checkIn).toContain('no ask in this note');
    expect(checkIn).toContain('Executive Director, All Peoples Community Center');

    const prompt = buildDonorStewardshipPrompt(donor, 'thank_you', context);
    expect(prompt).toContain('Brandy Muniz, Executive Director, All Peoples Community Center');
    expect(prompt).toContain('Winter Warmth Appeal');
    expect(prompt).toContain('After-School Tutoring');
    expect(prompt).toContain('never use fill-in brackets');

    const payload = buildDonorLiveDraftPayload({
      donor,
      stewardshipKind: 'thank_you',
      ...context,
    });
    expect(payload.subject).toBe('Thank you from All Peoples Community Center');
    expect(payload.fallbackBody).toContain('Brandy Muniz');
    expect(payload.citations).toEqual(
      expect.arrayContaining([
        'Campaigns supported: Winter Warmth Appeal, Youth Pantry Drive',
        'Active programs: After-School Tutoring, Family Food Pantry',
        'Relationship log: our conversation at the Fall Harvest Dinner',
      ]),
    );

    const briefPayload = buildDonorLiveDraftPayload({
      donor: { name: 'Anonymous', daysSinceLastGift: 0, giftCount: 1, totalGiven: 100 },
      mode: 'brief',
      stewardshipKind: 'check_in',
    });
    expect(briefPayload.kind).toBe('donor_brief');
    expect(briefPayload.citations).toContain('Most recent gift recorded today');
    expect(
      buildDonorBriefPrompt({ email: 'solo@example.org', giftCount: 1, totalGiven: 50 }),
    ).toContain('solo@example.org');
  });

  it('defaults pushDraftToSidePortal openPortal to true unless explicitly false', () => {
    const closed: Event[] = [];
    const portals: OpenSidePortalLiveDraftDetail[] = [];
    const onClosed = (e: Event) => closed.push(e);
    const onPortal = (e: Event) =>
      portals.push((e as CustomEvent<OpenSidePortalLiveDraftDetail>).detail);

    window.addEventListener(CLOSE_DONOR_CARD_POPUP_EVENT, onClosed);
    window.addEventListener(OPEN_SIDE_PORTAL_EVENT, onPortal);

    try {
      const payload = buildDonorLiveDraftPayload({
        donor: { id: 'd-1', name: 'Ada', email: 'ada@example.org', totalGiven: 200, giftCount: 1 },
        mode: 'note',
        stewardshipKind: 'thank_you',
      });

      pushDraftToSidePortal(payload);
      expect(portals[0]).toMatchObject({
        action: 'open',
        tab: 'live_draft',
        backgroundOnly: false,
      });

      pushDraftToSidePortal(payload, { openPortal: false });
      expect(closed).toHaveLength(0);
      expect(portals[1]).toMatchObject({ tab: 'live_draft', backgroundOnly: true });

      pushDraftToSidePortal(payload, { openPortal: true, closeModal: true });
      expect(closed).toHaveLength(1);
      expect(portals[2]).toMatchObject({
        action: 'open',
        tab: 'live_draft',
        backgroundOnly: false,
      });
    } finally {
      window.removeEventListener(CLOSE_DONOR_CARD_POPUP_EVENT, onClosed);
      window.removeEventListener(OPEN_SIDE_PORTAL_EVENT, onPortal);
    }
  });
});
