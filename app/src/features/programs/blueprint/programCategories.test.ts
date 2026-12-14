import { describe, expect, it } from 'vitest';
import { PROGRAM_DRAFT_CONTRACT as CONTRACT, toCreateData } from './programDraftContract';
import { programRecordToDraft } from './programRecordToDraft';

function draftWith(overrides: Record<string, unknown> = {}) {
  const result = CONTRACT.validate({ ...CONTRACT.empty(), name: 'Pantry', ...overrides });
  if (!('draft' in result)) throw new Error(`expected valid: ${JSON.stringify(result)}`);
  return result.draft;
}

/**
 * A program is routinely more than one thing. The list lives in
 * `workspace_config.categories`; `category` stays the single primary because 36
 * places read it.
 */
describe('a program can be several categories', () => {
  it('keeps every category, in the order they were picked', () => {
    const draft = draftWith({ categories: ['food', 'youth', 'education'] });
    expect(draft.categories).toEqual(['food', 'youth', 'education']);
  });

  it('makes the first one the primary column, never set on its own', () => {
    expect(draftWith({ categories: ['youth', 'food'] }).category).toBe('youth');
    // A candidate that only knows the old singular still lands correctly.
    expect(draftWith({ category: 'housing' }).categories).toEqual(['housing']);
    expect(draftWith({ category: 'housing' }).category).toBe('housing');
  });

  it('writes the primary to the column and the list to workspace_config', () => {
    const data = toCreateData(draftWith({ categories: ['food', 'youth'] }));
    expect(data.category).toBe('food');
    expect((data.workspace_config as Record<string, unknown>).categories).toEqual([
      'food',
      'youth',
    ]);
  });

  it('de-duplicates and drops blanks', () => {
    expect(draftWith({ categories: ['food', 'food', '  ', 'youth'] }).categories).toEqual([
      'food',
      'youth',
    ]);
  });

  it('rejects any category outside the taxonomy, not just the primary', () => {
    const result = CONTRACT.validate({
      ...CONTRACT.empty(),
      name: 'Pantry',
      categories: ['food', 'underwater-basket-weaving'],
    });
    if ('draft' in result) throw new Error('expected the unknown category to be refused');
    expect(result.issues.map((i) => i.field)).toContain('categories');
  });

  it('opens a program saved before this existed with its one category selected', () => {
    const draft = programRecordToDraft({ name: 'Pantry', category: 'food', workspace_config: {} });
    expect(draft.categories).toEqual(['food']);
  });

  it('prefers the saved list over the single column', () => {
    const draft = programRecordToDraft({
      name: 'Pantry',
      category: 'food',
      workspace_config: { categories: ['food', 'youth'] },
    });
    expect(draft.categories).toEqual(['food', 'youth']);
  });

  it('an empty draft has no categories and no primary', () => {
    expect(CONTRACT.empty().categories).toEqual([]);
    expect(CONTRACT.empty().category).toBeNull();
  });
});
