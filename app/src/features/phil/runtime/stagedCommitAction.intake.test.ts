import { describe, expect, it } from 'vitest';
import { parseStagedCommitAction, describeStagedCommit } from './stagedCommitAction';

const STAGED = {
  kind: 'program_intake',
  action: 'program-create',
  payload: { name: 'Weekend Backpack Meals', category: 'food', status: 'planning' },
  missing: ['budget', 'location', ''],
  prose: 'A weekly food program with volunteers, sites, and supplies.',
};

describe('parseStagedCommitAction program_intake', () => {
  it('parses the staged create into name + payload + missing + prose', () => {
    const parsed = parseStagedCommitAction(STAGED);
    expect(parsed).toEqual({
      kind: 'program_intake',
      name: 'Weekend Backpack Meals',
      payload: STAGED.payload,
      missing: ['budget', 'location'],
      prose: STAGED.prose,
    });
  });

  it('fails closed without a payload name (the skill would have asked, not staged)', () => {
    expect(parseStagedCommitAction({ kind: 'program_intake', payload: { name: '  ' } })).toBeNull();
    expect(parseStagedCommitAction({ kind: 'program_intake' })).toBeNull();
  });

  it('tolerates absent missing / prose fields', () => {
    const parsed = parseStagedCommitAction({
      kind: 'program_intake',
      payload: { name: 'Rides' },
    });
    expect(parsed).toEqual({
      kind: 'program_intake',
      name: 'Rides',
      payload: { name: 'Rides' },
      missing: [],
      prose: null,
    });
  });
});

describe('describeStagedCommit program_intake', () => {
  it('titles the card with the program name and uses the staged prose as the summary', () => {
    const parsed = parseStagedCommitAction(STAGED);
    const desc = describeStagedCommit(parsed!);
    expect(desc.title).toBe('New program: Weekend Backpack Meals');
    expect(desc.approveLabel).toBe('Create program');
    expect(desc.summary).toBe(STAGED.prose);
  });

  it('falls back to honest default copy when no prose was staged', () => {
    const parsed = parseStagedCommitAction({
      kind: 'program_intake',
      payload: { name: 'Rides' },
    });
    const desc = describeStagedCommit(parsed!);
    expect(desc.summary).toContain('Nothing is written until you approve.');
  });
});

describe('parseStagedCommitAction program_intake additionalDrafts', () => {
  it('parses valid additionalDrafts fail-closed and omits property when empty/invalid', () => {
    const parsed = parseStagedCommitAction({
      kind: 'program_intake',
      payload: { name: 'Primary', category: 'Food' },
      missing: ['location'],
      prose: 'Primary.',
      additionalDrafts: [
        {
          payload: { name: 'Pantry', description: 'Weekly' },
          missing: ['category', ' ', 42],
          prose: '2nd.',
        },
        null,
        { payload: { description: 'No name' } },
        { payload: { name: '   ' } },
        { payload: { name: 'Senior' }, prose: '  ' },
      ],
    });
    expect(parsed?.kind).toBe('program_intake');
    const drafts = parsed?.kind === 'program_intake' ? parsed.additionalDrafts : undefined;
    expect(drafts).toEqual([
      {
        name: 'Pantry',
        payload: { name: 'Pantry', description: 'Weekly' },
        missing: ['category'],
        prose: '2nd.',
      },
      { name: 'Senior', payload: { name: 'Senior' }, missing: [], prose: null },
    ]);

    const solo = parseStagedCommitAction({
      kind: 'program_intake',
      payload: { name: 'Solo' },
      additionalDrafts: [{ payload: { name: '' } }, 'bad'],
    });
    expect(solo?.kind === 'program_intake' && 'additionalDrafts' in solo).toBe(false);
  });
});
