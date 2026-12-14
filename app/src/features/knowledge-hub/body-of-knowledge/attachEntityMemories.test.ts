import { describe, expect, it } from 'vitest';

import { attachEntityMemories, matchEntityForMemory } from './attachEntityMemories';
import type { BokEntity, BokEntitySection } from './bokEntityTypes';
import type { MemoryEntry } from '../types';
import type { MemoryFacetId } from '../memories/memoryFacets';

function person(name: string, id = 'p1'): BokEntity {
  return {
    id: `person:${id}`,
    kind: 'person',
    title: name,
    subtitle: 'Director',
    blurb: null,
    imageUrl: null,
    fields: [{ label: 'Position', value: 'Director' }],
    source: 'team',
    matchKey: name,
    memoryIds: [],
  };
}

function section(id: MemoryFacetId, entities: BokEntity[]): BokEntitySection {
  return { id, heading: id, blurb: '', entities };
}

describe('matchEntityForMemory', () => {
  const ada = person('Ada Iyer', 't1');
  const sam = person('Sam Ortiz', 't2');

  it('attaches a note that names a person to that person', () => {
    const entry: MemoryEntry = {
      id: 'm1',
      content: 'Ada Iyer prefers morning check-ins with the site leads.',
      status: 'approved',
    };
    expect(matchEntityForMemory([ada, sam], entry)?.id).toBe('person:t1');
  });

  it('prefers the longest matchKey', () => {
    const short = person('Maria', 'short');
    const long = person('Maria Santos', 'long');
    const entry: MemoryEntry = {
      id: 'm1',
      content: 'Maria Santos runs canopy.',
      status: 'approved',
    };
    expect(matchEntityForMemory([short, long], entry)?.id).toBe('person:long');
  });

  it('ignores keys shorter than 4 characters', () => {
    const tiny = person('Sam', 'tiny');
    const entry: MemoryEntry = { id: 'm1', content: 'Sam signed the form.', status: 'approved' };
    expect(matchEntityForMemory([tiny], entry)).toBeNull();
  });
});

describe('attachEntityMemories', () => {
  it('claims a matching memory and leaves unmatched as a note in its facet', () => {
    const ada = person('Ada Iyer');
    const sections = attachEntityMemories(
      [section('people', [ada]), section('working', [])],
      [
        { id: 'm1', status: 'approved', content: 'Ada Iyer prefers morning check-ins.' },
        {
          id: 'm2',
          status: 'approved',
          content: 'When I ask, format the reply as a numbered list.',
        },
        { id: 'm3', status: 'candidate', content: 'Ada Iyer should not appear as a candidate.' },
      ],
    );
    const people = sections.find((s) => s.id === 'people');
    expect(people?.entities[0]?.memoryIds).toEqual(['m1']);
    const working = sections.find((s) => s.id === 'working');
    expect(working?.entities.some((entity) => entity.kind === 'note')).toBe(true);
    expect(JSON.stringify(sections)).not.toContain('should not appear as a candidate');
  });
});
