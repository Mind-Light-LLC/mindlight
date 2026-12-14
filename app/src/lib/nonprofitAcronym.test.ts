import { describe, expect, it } from 'vitest';
import {
  acronymCandidatePattern,
  acronymOf,
  einSearchTerms,
  isAcronymMatch,
  isEinMatch,
  looksLikeAcronym,
} from './nonprofitAcronym';

// The two real directory rows that collided on the 2026-09-08 rehearsal.
const NATIONAL = "Huntington's Disease Society of America";
const SPRINGFIELD = 'Hchdsa Charitable Foundation';

describe('acronymOf', () => {
  it.each([
    [NATIONAL, 'HDSA'],
    [SPRINGFIELD, 'HCF'],
    ['American Red Cross', 'ARC'],
    ['The Salvation Army', 'SA'],
    ['Boys & Girls Clubs of America, Inc.', 'BGCA'],
    ['Casa de la Familia', 'CF'],
    ['', ''],
  ])('%s -> %s', (name, expected) => {
    expect(acronymOf(name)).toBe(expected);
  });
});

describe('looksLikeAcronym', () => {
  it.each([
    ['HDSA', true],
    ['hdsa', true],
    [' arc ', true],
    ['OXFAM', true],
    ['UNICEF', true],
    ['UNESCO', true],
    ['narika', false],
    ['Narika', false],
    ['bridge', false],
    ['unicef', false],
    ['Huntington', false],
    ['Red Cross', false],
    ['13-3349872', false],
    ['a', false],
    ['', false],
  ])('%s -> %s', (query, expected) => {
    expect(looksLikeAcronym(query)).toBe(expected);
  });
});

describe('isAcronymMatch', () => {
  it('matches the national row for the acronym in any case, never the substring collision', () => {
    expect(isAcronymMatch(NATIONAL, 'HDSA')).toBe(true);
    expect(isAcronymMatch(NATIONAL, 'hdsa')).toBe(true);
    expect(isAcronymMatch(SPRINGFIELD, 'HDSA')).toBe(false);
    expect(isAcronymMatch(NATIONAL, '')).toBe(false);
  });
});

describe('acronymCandidatePattern', () => {
  it('fetches names starting with the first letter, lowercase for ilike', () => {
    expect(acronymCandidatePattern('HDSA')).toBe('h%');
    expect(acronymCandidatePattern(' arc')).toBe('a%');
  });
});

describe('isEinMatch', () => {
  it('matches a full EIN typed either way and nothing partial', () => {
    expect(isEinMatch('13-3349872', '133349872')).toBe(true);
    expect(isEinMatch('133349872', '13-3349872')).toBe(true);
    expect(isEinMatch('04-1234567', '13-3349872')).toBe(false);
    expect(isEinMatch('13-3349872', '13-33')).toBe(false);
    expect(isEinMatch(null, '13-3349872')).toBe(false);
  });
});

describe('einSearchTerms', () => {
  it('tries a full EIN bare and hyphenated whichever way it was typed', () => {
    expect(einSearchTerms('13-3349872')).toEqual(['133349872', '13-3349872']);
    expect(einSearchTerms('133349872')).toEqual(['133349872', '13-3349872']);
  });
  it('tries a partial number as typed and as digits', () => {
    expect(einSearchTerms('13-33')).toEqual(['13-33', '1333']);
    expect(einSearchTerms('1333')).toEqual(['1333']);
  });
  it('adds nothing for a name', () => {
    expect(einSearchTerms('Huntington')).toEqual([]);
  });
});
