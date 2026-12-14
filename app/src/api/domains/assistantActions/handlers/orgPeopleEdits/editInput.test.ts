import { describe, expect, it } from 'vitest';
import { readChoice, readId, readTextEdit } from './editInput';

/** Narrowing of the untrusted staged args into a patch. */

describe('readTextEdit', () => {
  it('leaves an absent key alone and clears on null or blank', () => {
    expect(readTextEdit({}, 'tagline', 'Tagline')).toEqual({ kind: 'absent' });
    expect(readTextEdit({ tagline: null }, 'tagline', 'Tagline')).toEqual({
      kind: 'set',
      value: null,
    });
    expect(readTextEdit({ tagline: '   ' }, 'tagline', 'Tagline')).toEqual({
      kind: 'set',
      value: null,
    });
  });

  it('trims text and refuses non-text or over-long values', () => {
    expect(readTextEdit({ tagline: '  Hi  ' }, 'tagline', 'Tagline')).toEqual({
      kind: 'set',
      value: 'Hi',
    });
    expect(readTextEdit({ tagline: 7 }, 'tagline', 'Tagline').kind).toBe('invalid');
    expect(readTextEdit({ tagline: 'abcdef' }, 'tagline', 'Tagline', 5).kind).toBe('invalid');
  });
});

describe('readChoice', () => {
  const STAGES = ['open', 'done'] as const;
  it('accepts only a listed value', () => {
    expect(readChoice({ s: 'done' }, 's', 'Stage', STAGES)).toEqual({ kind: 'set', value: 'done' });
    expect(readChoice({ s: 'cancelled' }, 's', 'Stage', STAGES).kind).toBe('invalid');
    expect(readChoice({}, 's', 'Stage', STAGES)).toEqual({ kind: 'absent' });
  });
});

describe('readId', () => {
  it('returns a trimmed id or null', () => {
    expect(readId({ id: ' abc ' }, 'id')).toBe('abc');
    expect(readId({ id: '' }, 'id')).toBeNull();
    expect(readId({ id: 4 }, 'id')).toBeNull();
  });
});
