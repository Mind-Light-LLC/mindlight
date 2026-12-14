import { describe, expect, it } from 'vitest';
import {
  PROGRAM_DRAFT_CONTRACT,
  toCreateData,
  toUpdateData,
  type ProgramDraftPayload,
} from './programDraftContract';

const CREATE_WHITELIST = new Set([
  'name',
  'description',
  'category',
  'budget',
  'frequency',
  'start_date',
  'staff_count',
  'beneficiaries_served',
  'location',
  'status',
  'color',
  'kpis',
  'assigned_staff',
  'lead_team_member_id',
  // The public face. Real columns the sheet did not expose until it gained the
  // cover uploader, the blurb field and the publish toggle.
  'cover_image_url',
  'public_blurb',
  'show_in_public_profile',
  'workspace_config',
]);

function fullDraft(overrides: Partial<ProgramDraftPayload> = {}): ProgramDraftPayload {
  return {
    ...PROGRAM_DRAFT_CONTRACT.empty(),
    name: 'Community Food Pantry',
    description: 'Weekly grocery distribution',
    category: 'food',
    budget: 12500,
    frequency: 'Weekly',
    start_date: '2026-08-01',
    staff_count: 3,
    beneficiaries_served: 150,
    location: 'Downtown',
    status: 'planning',
    color: 'linear-gradient(90deg, #10b981, #059669)',
    drivers: ['community_need', 'seasonal'],
    blueprintId: 'food-pantry',
    ...overrides,
  };
}

describe('PROGRAM_DRAFT_CONTRACT.validate', () => {
  it('accepts a full valid draft', () => {
    const result = PROGRAM_DRAFT_CONTRACT.validate(fullDraft());
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.draft.name).toBe('Community Food Pantry');
  });

  it('rejects an empty name', () => {
    const result = PROGRAM_DRAFT_CONTRACT.validate(fullDraft({ name: '   ' }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.issues.map((i) => i.field)).toContain('name');
  });

  it('rejects a negative budget', () => {
    const result = PROGRAM_DRAFT_CONTRACT.validate(fullDraft({ budget: -50 }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.issues.map((i) => i.field)).toContain('budget');
  });

  it('rejects a malformed date', () => {
    const result = PROGRAM_DRAFT_CONTRACT.validate(fullDraft({ start_date: 'someday' }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.issues.map((i) => i.field)).toContain('start_date');
  });

  it('rejects an unknown category value', () => {
    const result = PROGRAM_DRAFT_CONTRACT.validate(fullDraft({ category: 'space-travel' }));
    expect(result.ok).toBe(false);
    // Reported against `categories`, not `category`: a program can be several
    // things now, the list is where the values live, and `category` is derived
    // from its first entry rather than set on its own.
    if (!result.ok) expect(result.issues.map((i) => i.field)).toContain('categories');
  });
});

describe('toCreateData', () => {
  it('emits only whitelisted columns and nests creation_context without clobbering seed keys', () => {
    const draft = fullDraft({
      workspaceConfigSeed: {
        program_surface_v1: { headline: 'Pantry' },
        created_from_template: 'food-pantry',
      },
    });
    const data = toCreateData(draft);
    Object.keys(data).forEach((key) => expect(CREATE_WHITELIST.has(key)).toBe(true));

    const workspaceConfig = data.workspace_config as Record<string, unknown>;
    expect(workspaceConfig.program_surface_v1).toEqual({ headline: 'Pantry' });
    expect(workspaceConfig.created_from_template).toBe('food-pantry');
    expect(workspaceConfig.creation_context).toEqual({
      drivers: ['community_need', 'seasonal'],
      blueprintId: 'food-pantry',
      source: 'blueprint_sheet',
    });
    expect(data).not.toHaveProperty('drivers');
    expect(data).not.toHaveProperty('passthrough');
  });
});

describe('toUpdateData', () => {
  it('merges edited fields over passthrough and preserves workspace_config keys', () => {
    const draft = fullDraft({
      name: 'Renamed Pantry',
      passthrough: {
        assigned_staff: ['user-1', 'user-2'],
        campaign_id: 'camp-9',
        cover_image_url: 'https://mindlight.studio/cover.png',
        kpis: { targets: [{ metric: 'meals', target: '100' }] },
        workspace_config: {
          program_spec_v1: { problem_statement: 'Hunger' },
          milestones: [{ title: 'Launch' }],
          creation_context: { drivers: [], blueprintId: null, source: 'blueprint_sheet' },
        },
      },
    });

    const data = toUpdateData(draft);
    expect(data.name).toBe('Renamed Pantry');
    // assigned_staff is a TYPED field now, so the draft is the truth and an
    // edit that clears everyone actually clears them. The legacy passthrough
    // copy no longer wins, which is what makes unassigning possible at all.
    expect(data.assigned_staff).toEqual([]);
    expect(data.campaign_id).toBe('camp-9');
    // cover_image_url is a TYPED field now, for the same reason assigned_staff
    // is: the draft is the truth, so removing a cover actually removes it. A
    // real edit never loses one, because `programRecordToDraft` reads the
    // column straight off the record (see programIdentityRoundTrip.test.ts).
    // This draft was built by hand with the value only in the passthrough blob,
    // which is now exactly the "the sheet cleared it" case.
    expect(data.cover_image_url).toBeNull();
    expect(data.kpis).toEqual({ targets: [{ metric: 'meals', target: '100' }] });

    const workspaceConfig = data.workspace_config as Record<string, unknown>;
    expect(workspaceConfig.program_spec_v1).toEqual({ problem_statement: 'Hunger' });
    expect(workspaceConfig.milestones).toEqual([{ title: 'Launch' }]);
    expect(workspaceConfig.creation_context).toEqual({
      drivers: ['community_need', 'seasonal'],
      blueprintId: 'food-pantry',
      source: 'blueprint_sheet',
    });

    // No synthetic keys.
    expect(data).not.toHaveProperty('drivers');
    expect(data).not.toHaveProperty('blueprintId');
    expect(data).not.toHaveProperty('workspaceConfigSeed');
    expect(data).not.toHaveProperty('passthrough');
  });
});

describe('assigned_staff migration from passthrough', () => {
  it('hoists a legacy passthrough assignment into the typed field on parse', () => {
    // Drafts saved before the sheet gained a picker carried assigned_staff in
    // the passthrough blob. Parsing must not lose them.
    const result = PROGRAM_DRAFT_CONTRACT.validate({
      name: 'Pantry',
      passthrough: { assigned_staff: ['team-1', 'team-2'] },
    });

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.draft.assigned_staff).toEqual(['team-1', 'team-2']);
  });

  it('prefers an explicit assignment over the legacy blob', () => {
    const result = PROGRAM_DRAFT_CONTRACT.validate({
      name: 'Pantry',
      assigned_staff: ['team-9'],
      passthrough: { assigned_staff: ['team-1'] },
    });

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.draft.assigned_staff).toEqual(['team-9']);
  });

  it('lets the roster outrank a typed staff_count on save', () => {
    const data = toUpdateData({
      ...PROGRAM_DRAFT_CONTRACT.empty(),
      name: 'Pantry',
      staff_count: 12,
      assigned_staff: ['team-1', 'team-2'],
    });

    expect(data.staff_count).toBe(2);
  });
});
