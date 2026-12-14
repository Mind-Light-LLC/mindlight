import { describe, expect, it } from 'vitest';
import { CAMPAIGN_TYPES } from '../wizard/campaignUtils';
import {
  CAMPAIGN_DRAFT_CONTRACT as CONTRACT,
  CAMPAIGN_TYPE_OPTIONS,
  campaignRecordToDraft,
  toSaveData,
} from './campaignDraftContract';

function validDraft(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return { ...CONTRACT.empty(), name: '2026 Year-End Appeal', ...overrides };
}

function issuesOf(candidate: unknown) {
  const result = CONTRACT.validate(candidate);
  return 'issues' in result ? result.issues : [];
}

describe('campaign draft contract', () => {
  it('declares the campaign record type', () => {
    expect(CONTRACT.recordType).toBe('campaign');
  });

  it('an empty draft fails on the name alone', () => {
    expect(issuesOf(CONTRACT.empty())).toEqual([
      { field: 'name', message: 'Campaign name is required.' },
    ]);
  });

  it('defaults to an annual fund, which is what most orgs run', () => {
    expect(CONTRACT.empty().campaignType).toBe('annual-fund');
    expect(CONTRACT.empty().reportingFrequency).toBe('monthly');
  });

  it('rejects a type outside the taxonomy', () => {
    expect(issuesOf(validDraft({ campaignType: 'bake-sale' })).map((i) => i.field)).toContain(
      'campaignType',
    );
  });

  it('rejects a negative goal', () => {
    expect(issuesOf(validDraft({ goal: -50 })).map((i) => i.field)).toContain('goal');
  });

  it('parses a typed currency string', () => {
    const result = CONTRACT.validate(validDraft({ goal: '$12,500' }));
    if (!('draft' in result)) throw new Error('expected valid');
    expect(result.draft.goal).toBe(12500);
  });

  it('rejects an end before the start', () => {
    expect(issuesOf(validDraft({ startDate: '2026-10-01', endDate: '2026-09-01' }))).toContainEqual(
      { field: 'endDate', message: 'The end is before the start.' },
    );
  });

  it('makes a publicly listed campaign say something a stranger can read', () => {
    expect(issuesOf(validDraft({ showOnMap: true })).map((i) => i.field)).toContain(
      'mapDescription',
    );
    // The donor-facing sentence satisfies it too; it is what the map falls back to.
    expect(
      issuesOf(validDraft({ showOnMap: true, impactStatement: 'Feeds 200 families.' })),
    ).toEqual([]);
  });

  it('leaves a private campaign alone', () => {
    expect(issuesOf(validDraft({ showOnMap: false }))).toEqual([]);
  });

  it('makes every listed item say what it is', () => {
    const issues = issuesOf(
      validDraft({ lineItems: [{ id: 'a', name: '', quantity: 1, unitCost: '10' }] }),
    );
    expect(issues.map((i) => i.field)).toContain('lineItems');
  });

  it('gives an unsaved line item a key the editor can render', () => {
    const result = CONTRACT.validate(validDraft({ lineItems: [{ name: 'Cots', quantity: 4 }] }));
    if (!('draft' in result)) throw new Error('expected valid');
    expect(result.draft.lineItems[0].id).toBe('draft-0');
  });

  it('the taxonomy matches the types the picker renders', () => {
    expect([...CAMPAIGN_TYPE_OPTIONS].sort()).toEqual(CAMPAIGN_TYPES.map((t) => t.id).sort());
  });
});

describe('toSaveData', () => {
  it('carries provenance, which campaigns has a real column for', () => {
    const result = CONTRACT.validate(validDraft({ drivers: ['board_direction'] }));
    if (!('draft' in result)) throw new Error('expected valid');
    expect(toSaveData(result.draft).creationContext).toEqual({
      drivers: ['board_direction'],
      blueprintId: null,
      source: 'blueprint_sheet',
    });
  });

  it('preserves what the sheet does not edit', () => {
    const draft = campaignRecordToDraft({
      id: 'c1',
      name: 'Capital push',
      checklist: [{ id: 'case_statement', completed: true }],
      checklist_progress: 12,
      donation_tiers: [{ amount: 50 }],
      ready_to_launch: true,
    });
    const data = toSaveData(draft);
    // The quiet-phase dashboard owns the checklist now; saving from the sheet
    // must not wipe what it recorded.
    expect(data.checklist).toEqual([{ id: 'case_statement', completed: true }]);
    expect(data.checklistProgress).toBe(12);
    expect(data.donationTiers).toEqual([{ amount: 50 }]);
    expect(data.readyToLaunch).toBe(true);
  });

  it('reads a row back into a draft, including why it was made', () => {
    const draft = campaignRecordToDraft({
      id: 'c1',
      name: 'Emergency roof',
      campaign_type: 'emergency',
      goal: 8000,
      show_on_map: true,
      map_description: 'The roof is leaking over the pantry.',
      creation_context: {
        drivers: ['community_need'],
        blueprintId: null,
        source: 'blueprint_sheet',
      },
    });
    expect(draft.campaignType).toBe('emergency');
    expect(draft.goal).toBe(8000);
    expect(draft.showOnMap).toBe(true);
    expect(draft.drivers).toEqual(['community_need']);
  });
});
