import { describe, expect, it, vi } from 'vitest';
import { campaignsPageFixture, readOf } from '../data/campaignsPageData';
import {
  CAMPAIGN_STATUS_OPTIONS,
  PROSPECT_STAGES,
  buildCampaignProgressCsv,
  buildGiftPyramidTiers,
  dbStatusFromUi,
  downloadCampaignProgressCsv,
  labelForWorkbenchStatus,
  milestoneProgressPercent,
  nextProspectStage,
  readStoredProspects,
  seedCampaignMilestones,
  slugifyCampaignFilename,
  uiStatusFromCampaign,
} from './campaignWorkbenchModel';

describe('campaignWorkbenchModel', () => {
  it('maps between UI workbench statuses and database campaign statuses cleanly', () => {
    expect(CAMPAIGN_STATUS_OPTIONS).toHaveLength(3);
    expect(uiStatusFromCampaign('active')).toBe('active');
    expect(uiStatusFromCampaign('completed')).toBe('completed');
    expect(uiStatusFromCampaign('draft')).toBe('quiet_phase');
    expect(uiStatusFromCampaign(null)).toBe('quiet_phase');

    expect(dbStatusFromUi('active')).toBe('active');
    expect(dbStatusFromUi('quiet_phase')).toBe('draft');
    expect(dbStatusFromUi('completed')).toBe('completed');

    expect(labelForWorkbenchStatus('active')).toBe('Active');
    expect(labelForWorkbenchStatus('quiet_phase')).toBe('Quiet Phase');
    expect(labelForWorkbenchStatus('completed')).toBe('Completed');
  });

  it('builds escaped campaign progress CSV with verified figures and handles browser download', () => {
    const fixture = campaignsPageFixture();
    const csv = buildCampaignProgressCsv(fixture);
    const lines = csv.split('\n');
    expect(lines).toHaveLength(3);
    expect(lines[0]).toContain('Campaign ID,Campaign Name,Status,Goal USD,Gifts Received USD');
    expect(lines[1]).toContain('camp-winter,Winter Appeal,Quiet Phase,,0,0,0,0,0,0,');
    expect(lines[2]).toContain(
      'camp-stage,Stage Door,Active,1200000,36000,30,376000,76000,3,412000,34%',
    );

    const dangerousFixture = campaignsPageFixture({
      campaigns: [
        {
          id: 'c-1',
          name: '=SUM(A1), "Special"',
          status: 'active',
          goal: 50_000,
          startDate: null,
          endDate: null,
          document: null,
        },
      ],
      reads: {
        campaigns: readOf(false, null),
        pledges: readOf(false, 'Offline'),
        giftTotals: readOf(false, 'Offline'),
      },
    });
    const safeCsv = buildCampaignProgressCsv(dangerousFixture);
    expect(safeCsv).toContain('"\'=SUM(A1), ""Special"""');
    expect(safeCsv).toContain('unavailable');

    expect(slugifyCampaignFilename('Stage Door 2026!')).toBe('stage-door-2026-progress.csv');
    expect(slugifyCampaignFilename('   ')).toBe('campaign-progress.csv');

    const createObjectURL = vi.fn(() => 'blob:mock-csv');
    const revokeObjectURL = vi.fn();
    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;
    Object.defineProperty(URL, 'createObjectURL', { value: createObjectURL, configurable: true });
    Object.defineProperty(URL, 'revokeObjectURL', { value: revokeObjectURL, configurable: true });
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    try {
      expect(downloadCampaignProgressCsv(csv, 'stage-door-progress.csv')).toBe(true);
      expect(createObjectURL).toHaveBeenCalledTimes(1);
      expect(clickSpy).toHaveBeenCalledTimes(1);
      expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock-csv');
    } finally {
      clickSpy.mockRestore();
      Object.defineProperty(URL, 'createObjectURL', { value: originalCreate, configurable: true });
      Object.defineProperty(URL, 'revokeObjectURL', { value: originalRevoke, configurable: true });
    }
  });

  it('calculates 4-tier gift pyramid coverage from target goal and commitment amounts', () => {
    const tiers = buildGiftPyramidTiers(1_000_000, [250_000, 120_000, 100_000, 55_000, 12_000]);
    expect(tiers.map((t) => [t.key, t.minGift, t.securedCount, t.securedAmount])).toEqual([
      ['anchor', 200_000, 1, 250_000],
      ['major', 100_000, 2, 220_000],
      ['leadership', 50_000, 1, 55_000],
      ['community', 10_000, 1, 12_000],
    ]);

    const fallbackTiers = buildGiftPyramidTiers(null, []);
    expect(fallbackTiers[0]?.minGift).toBe(20_000);
  });

  it('advances quiet-phase prospect stages and reads persisted prospects safely', () => {
    expect(PROSPECT_STAGES).toEqual(['Identified', 'Cultivating', 'Ask Scheduled', 'Committed']);
    expect(nextProspectStage('Identified')).toBe('Cultivating');
    expect(nextProspectStage('Cultivating')).toBe('Ask Scheduled');
    expect(nextProspectStage('Ask Scheduled')).toBe('Committed');
    expect(nextProspectStage('Committed')).toBeNull();

    expect(readStoredProspects(null)).toEqual([]);
    expect(
      readStoredProspects({
        creation_context: {
          quiet_phase_prospects: [
            {
              id: 'p-1',
              name: ' Clara Chen ',
              email: ' clara@org.test ',
              askAmount: 75000,
              stage: 'Cultivating',
            },
            { name: '' },
            { name: 'Unknown Stage', stage: 'Invalid', askAmount: -10 },
          ],
        },
      }),
    ).toEqual([
      {
        id: 'p-1',
        name: 'Clara Chen',
        email: 'clara@org.test',
        askAmount: 75_000,
        stage: 'Cultivating',
      },
      {
        id: 'prospect-3',
        name: 'Unknown Stage',
        email: '',
        askAmount: 0,
        stage: 'Identified',
      },
    ]);
  });

  it('seeds campaign milestones from saved checklist or critical phase defaults and computes progress', () => {
    const seeded = seedCampaignMilestones(null);
    expect(seeded.length).toBeGreaterThanOrEqual(4);
    expect(milestoneProgressPercent(seeded)).toBe(0);
    expect(milestoneProgressPercent([])).toBe(0);

    const custom = seedCampaignMilestones({
      checklist: [
        {
          id: 'm-1',
          title: 'Board 100% giving',
          phaseName: 'Quiet Phase',
          dueDate: '2026-12-01',
          completed: true,
        },
        { id: 'm-2', label: 'Lead gift committed', completed: false },
      ],
    });
    expect(custom).toEqual([
      {
        id: 'm-1',
        title: 'Board 100% giving',
        phaseName: 'Quiet Phase',
        dueDate: '2026-12-01',
        completed: true,
      },
      {
        id: 'm-2',
        title: 'Lead gift committed',
        phaseName: 'Quiet Phase',
        dueDate: '',
        completed: false,
      },
    ]);
    expect(milestoneProgressPercent(custom)).toBe(50);
  });
});
