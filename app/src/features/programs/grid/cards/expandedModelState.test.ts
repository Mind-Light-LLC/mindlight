import { describe, expect, it } from 'vitest';
import { countOf, expandedReadState, wholeDollars } from './expandedModelState';

describe('expandedModelState', () => {
  it('formats dollars, counts, and read states cleanly', () => {
    expect(wholeDollars(4200)).toBe('$4,200');
    expect(countOf(1, 'program')).toBe('1 program');
    expect(countOf(3, 'program')).toBe('3 programs');
    expect(expandedReadState({ state: 'loading', error: null })).toEqual({ loading: true });
    expect(expandedReadState({ state: 'failed', error: 'boom' }).error).toBeTruthy();
  });
});
