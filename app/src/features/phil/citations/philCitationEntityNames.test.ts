import { describe, expect, it } from 'vitest';
import {
  entityIdForCitation,
  entityKindForCitation,
  indexRowsByName,
  resolveCitationName,
} from './philCitationEntityNames';
import type { PhilCitation } from '@/types/philEnvelope';

const program = (id: string): PhilCitation => ({ kind: 'program', programId: id });

describe('philCitationEntityNames', () => {
  it('names a cited program instead of falling back to its kind', () => {
    const index = { program: { p1: 'Watts Mobile Health Clinic' } };
    expect(resolveCitationName(program('p1'), index)).toBe('Watts Mobile Health Clinic');
  });

  it('returns null for an unknown id so the caller keeps the kind label', () => {
    expect(resolveCitationName(program('missing'), { program: { p1: 'Watts' } })).toBeNull();
    expect(resolveCitationName(program('p1'), null)).toBeNull();
    expect(resolveCitationName(program('p1'), {})).toBeNull();
  });

  it('ignores a blank name rather than blanking the pill', () => {
    expect(resolveCitationName(program('p1'), { program: { p1: '   ' } })).toBeNull();
  });

  it('returns null for kinds that have no display name', () => {
    const chunk: PhilCitation = { kind: 'chunk', chunkId: 'c1', score: 0.9 };
    expect(entityKindForCitation(chunk)).toBeNull();
    expect(entityIdForCitation(chunk)).toBeNull();
    expect(resolveCitationName(chunk, { program: { c1: 'Nope' } })).toBeNull();
  });

  it('pulls the id off each entity-shaped citation kind', () => {
    expect(entityIdForCitation(program('p1'))).toBe('p1');
    expect(entityIdForCitation({ kind: 'campaign', campaignId: 'c9' })).toBe('c9');
    expect(entityIdForCitation({ kind: 'event', eventId: 'e4' })).toBe('e4');
    expect(entityIdForCitation({ kind: 'team', memberId: 'm2' })).toBe('m2');
  });

  it('indexes rows across the id and name spellings the domains use', () => {
    expect(
      indexRowsByName([
        { id: 'p1', name: 'River Watershed Cleanup' },
        { id: 'p2', title: 'Urban Canopy' },
        { programId: 'p3', name: 'Outdoor Leadership' },
        { id: 'p4' },
        { name: 'no id' },
        null,
        'nonsense',
      ]),
    ).toEqual({
      p1: 'River Watershed Cleanup',
      p2: 'Urban Canopy',
      p3: 'Outdoor Leadership',
    });
  });

  it('tolerates a non-array payload', () => {
    expect(indexRowsByName(undefined)).toEqual({});
    expect(indexRowsByName({ programs: [] })).toEqual({});
  });
});
