import { describe, expect, it } from 'vitest';
import {
  PROGRAM_ICON_CATALOG,
  PROGRAM_ICON_IDS,
  programIconById,
  programIconIdFor,
} from './programIconCatalog';
import { resolveProgramVisualIdentity } from './programVisualIdentity';

describe('program icon catalog', () => {
  it('has unique, non-empty ids', () => {
    expect(new Set(PROGRAM_ICON_IDS).size).toBe(PROGRAM_ICON_IDS.length);
    for (const id of PROGRAM_ICON_IDS) expect(id.trim()).not.toBe('');
  });

  it('covers the breadth of nonprofit work, not just the first orgs we had', () => {
    // A vocabulary without these told whole categories of org the product was
    // not built for them. Named explicitly so a future trim has to argue with it.
    for (const id of [
      'animals',
      'legal',
      'disaster',
      'seniors',
      'early-years',
      'water',
      'faith',
      'transport',
      'recycling',
    ]) {
      expect(PROGRAM_ICON_IDS).toContain(id);
    }
  });

  it('resolves a known id and refuses an unknown one', () => {
    expect(programIconById('animals')?.label).toBe('Animals');
    expect(programIconById('not-a-real-id')).toBeNull();
    expect(programIconById(null)).toBeNull();
    expect(programIconById('  ')).toBeNull();
  });

  it('maps an inferred glyph back to its catalog id', () => {
    const meals = PROGRAM_ICON_CATALOG.find((e) => e.id === 'meals');
    expect(programIconIdFor(meals!.Icon)).toBe('meals');
  });
});

describe('an explicit icon beats inference', () => {
  it('honours the override even when the name implies something else', () => {
    const inferred = resolveProgramVisualIdentity({ name: 'Saturday Food Pantry' });
    expect(inferred.iconId).toBe('meals');

    const overridden = resolveProgramVisualIdentity({
      name: 'Saturday Food Pantry',
      iconId: 'animals',
    });
    expect(overridden.iconId).toBe('animals');
    expect(overridden.Icon).not.toBe(inferred.Icon);
  });

  it('falls back to inference when the stored id was retired', () => {
    const resolved = resolveProgramVisualIdentity({
      name: 'Saturday Food Pantry',
      iconId: 'a-glyph-we-removed',
    });
    expect(resolved.iconId).toBe('meals');
  });

  it('still yields a glyph for a program with nothing set', () => {
    const resolved = resolveProgramVisualIdentity({});
    expect(resolved.Icon).toBeTruthy();
    expect(resolved.background).toMatch(/gradient\(/);
  });
});
