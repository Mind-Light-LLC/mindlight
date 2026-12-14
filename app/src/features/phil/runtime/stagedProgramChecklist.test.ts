import { describe, expect, it } from 'vitest';
import {
  applyInlineProgramEdits as applyEdits,
  computeOpenProgramFields as openFields,
  parseStagedProgramChecklist as parse,
  readProgramInlineEdits as readEdits,
} from './stagedProgramChecklist';

describe('parseStagedProgramChecklist', () => {
  it('returns empty when no program creates exist', () => {
    expect(parse(null, undefined)).toEqual([]);
    expect(parse({ kind: 'grant_submit', applicationId: 'a1' }, [])).toEqual([]);
    expect(parse(null, [{ target: 'event-create', label: 'Gala' }])).toEqual([]);
  });

  it('collects primary + additionalDrafts with checked=true and merges taskActions case-insensitively', () => {
    const draftOnly = parse({
      kind: 'program_intake',
      payload: { name: 'Mentorship', category: 'Edu' },
      missing: ['location'],
      prose: 'Primary.',
      additionalDrafts: [
        { payload: { name: 'Lab', description: 'FAFSA' }, missing: ['category'], prose: null },
        { payload: { name: '  mentorship  ' }, missing: [] },
      ],
    });
    expect(draftOnly.map((i) => [i.id, i.name, i.missing, i.prose, i.checked, i.source])).toEqual([
      ['draft-0', 'Mentorship', ['location'], 'Primary.', true, 'draft_action'],
      ['draft-1', 'Lab', ['category'], null, true, 'draft_action'],
    ]);

    const merged = parse({ kind: 'program_intake', payload: { name: 'Meals' }, missing: [] }, [
      { target: 'program-create', data: { name: '  meals ' } },
      { target: 'program-create', data: { name: 'Clinic', location: 'Fruitvale' } },
      { target: 'program-create', args: { name: 'Coding', description: 'Robotics' } },
      { target: 'program-create', label: 'Tech Help' },
      { target: 'program-create', label: 'program-create' },
      { target: 'task-create', label: 'Other' },
    ]);
    expect(merged.map((i) => [i.id, i.name, i.source, i.payload])).toEqual([
      ['draft-0', 'Meals', 'draft_action', { name: 'Meals' }],
      ['task-1', 'Clinic', 'task_action', { name: 'Clinic', location: 'Fruitvale' }],
      ['task-2', 'Coding', 'task_action', { name: 'Coding', description: 'Robotics' }],
      ['task-3', 'Tech Help', 'task_action', { name: 'Tech Help' }],
    ]);
  });
});

describe('applyInlineProgramEdits, readProgramInlineEdits, and computeOpenProgramFields', () => {
  it('reads aliases, clones/trims edits, clears blank optionals, preserves name, and computes open fields', () => {
    const aliases = readEdits({
      name: 'Pantry',
      summary: 'Groceries',
      target_beneficiaries: 'Families',
    });
    expect(aliases).toEqual({
      name: 'Pantry',
      description: 'Groceries',
      category: '',
      location: '',
      targetBeneficiaries: 'Families',
    });

    const orig: Record<string, unknown> = {
      name: 'Art',
      description: 'Old',
      category: 'Arts',
      location: 'Oakland',
      target_beneficiaries: 'Teens',
      workspace_config: { source: 'phil' },
    };
    const edited = applyEdits(orig, {
      name: '  Studio  ',
      description: ' ',
      category: ' Youth ',
      targetBeneficiaries: ' Teens ',
    });
    expect(orig.name).toBe('Art');
    expect(edited).toEqual({
      name: 'Studio',
      category: 'Youth',
      location: 'Oakland',
      targetBeneficiaries: 'Teens',
      workspace_config: { source: 'phil' },
    });
    expect('description' in edited || 'target_beneficiaries' in edited).toBe(false);

    const keepName = applyEdits(edited, { name: '  ', targetBeneficiaries: '' });
    expect(keepName.name).toBe('Studio');
    expect('targetBeneficiaries' in keepName).toBe(false);

    const full = {
      name: 'Literacy',
      description: 'Reading',
      category: 'Edu',
      location: 'SJ',
      targetBeneficiaries: 'K-5',
    };
    expect(
      openFields(full, [
        'category',
        'a one-line description',
        'location',
        'target beneficiaries',
        'a start date',
        'custom',
      ]),
    ).toEqual(['a start date', 'custom']);
    expect(openFields({ name: 'Food', category: 'Nutrition' })).toEqual([
      'description',
      'location',
      'target beneficiaries',
    ]);
  });
});
