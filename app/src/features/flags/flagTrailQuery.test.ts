import { describe, expect, it } from 'vitest';
import { readFlagTrailQuery, stripFlagTrailQuery } from './flagTrailQuery';

const ID = '8c2f41d0-1a2b-4c3d-8e4f-000000000000';

describe('readFlagTrailQuery', () => {
  it('reads a UUID and one of the two exact words, with or without the leading ?', () => {
    expect(readFlagTrailQuery(`?flags=${ID}&answer=fixed`)).toEqual({
      flagId: ID,
      answer: 'fixed',
    });
    expect(readFlagTrailQuery(`flags=${ID}&answer=still&tab=home`)).toEqual({
      flagId: ID,
      answer: 'still',
    });
    expect(readFlagTrailQuery(`?flags=${ID.toUpperCase()}`)).toEqual({ flagId: ID, answer: null });
  });

  it('reads anything else as null, key by key', () => {
    expect(readFlagTrailQuery('')).toEqual({ flagId: null, answer: null });
    expect(readFlagTrailQuery('?tab=home')).toEqual({ flagId: null, answer: null });
    for (const bad of ['8c2f41d0', 'not-a-uuid', `${ID}x`, `${ID}'; drop table`, ' ']) {
      expect(readFlagTrailQuery(`?flags=${encodeURIComponent(bad)}&answer=fixed`)).toEqual({
        flagId: null,
        answer: 'fixed',
      });
    }
    for (const bad of ['Fixed', 'STILL', 'fixed ', 'yes', '']) {
      expect(readFlagTrailQuery(`?flags=${ID}&answer=${encodeURIComponent(bad)}`)).toEqual({
        flagId: ID,
        answer: null,
      });
    }
  });
});

describe('stripFlagTrailQuery', () => {
  it('removes only the two keys and keeps every other pair verbatim', () => {
    expect(stripFlagTrailQuery(`?flags=${ID}&answer=fixed&tab=donors%3Asegments`)).toBe(
      '?tab=donors%3Asegments',
    );
    expect(stripFlagTrailQuery(`?tab=home&flags=${ID}&q=a+b&answer=still`)).toBe('?tab=home&q=a+b');
    expect(stripFlagTrailQuery('?tab=home')).toBe('?tab=home');
    expect(stripFlagTrailQuery(`flags=${ID}&tab=home`)).toBe('?tab=home');
  });

  it('returns an empty string when nothing is left, which is what location.search reads then', () => {
    expect(stripFlagTrailQuery(`?flags=${ID}&answer=fixed`)).toBe('');
    expect(stripFlagTrailQuery('?flags=&answer=')).toBe('');
    expect(stripFlagTrailQuery('')).toBe('');
    expect(stripFlagTrailQuery('?')).toBe('');
  });

  it('leaves a key that merely contains the words alone', () => {
    expect(stripFlagTrailQuery('?flagsx=1&myanswer=2&flags_id=3')).toBe(
      '?flagsx=1&myanswer=2&flags_id=3',
    );
  });
});
