import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const philMocks = vi.hoisted(() => ({
  openSidePortal: vi.fn(),
}));

vi.mock('@features/phil', () => ({
  OPEN_SIDE_PORTAL_EVENT: 'ml-open-side-portal',
  openSidePortal: philMocks.openSidePortal,
}));

import { CASE_CARD } from '../cards/campaignsCards';
import { campaignsPageFixture, readOf } from '../data/campaignsPageData';
import {
  CAMPAIGNS_ACCENT_HEX,
  buildCampaignCardAskPhilDraft,
  openCampaignSidePortalDraft,
} from './campaignSidePortalBridge';

describe('campaignSidePortalBridge', () => {
  beforeEach(() => {
    philMocks.openSidePortal.mockClear();
    document.body.innerHTML = '';
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('stamps Campaigns domainLabel and #2563eb accentHex, opens live_draft, and closes popup when workbench slot is absent', () => {
    const closePopup = vi.fn();
    const result = openCampaignSidePortalDraft(
      {
        id: 'draft-1',
        kind: 'stewardship_note',
        artifactKind: 'campaign-case',
        title: 'Stage Door · Progress Update',
        subject: 'Stage Door update',
        fallbackBody: 'Verified body',
        prompt: 'Write update',
        citations: ['Goal: $1,200,000'],
        autoStream: true,
      },
      closePopup,
    );

    expect(CAMPAIGNS_ACCENT_HEX).toBe('#2563eb');
    expect(result).toMatchObject({
      id: 'draft-1',
      domainLabel: 'Campaigns',
      accentHex: '#2563eb',
      artifactKind: 'campaign-case',
    });
    expect(philMocks.openSidePortal).toHaveBeenCalledWith({
      action: 'open',
      tab: 'live_draft',
      liveDraft: result,
    });
    expect(closePopup).toHaveBeenCalledTimes(1);
  });

  it('keeps popup open when #ml-side-portal-card-workbench-slot is mounted in the DOM', () => {
    const slot = document.createElement('div');
    slot.id = 'ml-side-portal-card-workbench-slot';
    document.body.appendChild(slot);

    const closePopup = vi.fn();
    openCampaignSidePortalDraft(
      {
        id: 'draft-2',
        kind: 'donor_brief',
        artifactKind: 'campaign-case',
        bodyLabel: 'Case for Support',
        title: 'Case for Support',
        subject: 'Case for Support',
        fallbackBody: 'Case text',
        prompt: 'Stream case',
        citations: [],
        autoStream: true,
      },
      closePopup,
    );

    expect(philMocks.openSidePortal).toHaveBeenCalledTimes(1);
    expect(closePopup).not.toHaveBeenCalled();
  });

  it('builds grounded Ask Phil Side Portal briefs with and without active campaign data', () => {
    const bare = buildCampaignCardAskPhilDraft(CASE_CARD, null);
    expect(bare.kind).toBe('donor_brief');
    expect(bare.artifactKind).toBe('campaign-case');
    expect(bare.title).toBe('Case builder · Campaign Brief');
    expect(bare.citations).toContain('Workspace card: Case builder');

    const rich = buildCampaignCardAskPhilDraft(CASE_CARD, campaignsPageFixture());
    expect(rich.title).toBe('Stage Door · Case builder Brief');
    expect(rich.fallbackBody).toContain('$412,000 combined of $1,200,000 (34%)');
    expect(rich.citations).toEqual(
      expect.arrayContaining([
        'Campaign record: Stage Door (active)',
        'Campaign goal: $1,200,000',
        'Verified gifts received: $36,000 across 30 gifts',
        'Open pledges: $376,000 across 3 pledges ($76,000 paid)',
        'Saved case draft: 1,840 words',
      ]),
    );

    const partial = buildCampaignCardAskPhilDraft(
      CASE_CARD,
      campaignsPageFixture({
        reads: {
          campaigns: readOf(false, null),
          pledges: readOf(false, 'Offline'),
          giftTotals: readOf(false, 'Offline'),
        },
      }),
    );
    expect(partial.fallbackBody).toContain('Combined total pending gift or pledge read');
  });
});
