import { describe, expect, it } from 'vitest';

import { classifyMemoryFacet, groupEntriesByFacet, MEMORY_FACETS } from './memoryFacets';
import type { MemoryEntry } from './philMemoryModalTypes';

const entry = (over: Partial<MemoryEntry>): MemoryEntry => ({ id: over.id ?? 'm', ...over });

describe('classifyMemoryFacet', () => {
  it('honors an explicit structured_payload.facet', () => {
    expect(
      classifyMemoryFacet(entry({ structured_payload: { facet: 'impact' }, content: 'grant' })),
    ).toBe('impact');
  });

  it('ignores an unknown explicit facet and falls through', () => {
    expect(
      classifyMemoryFacet(
        entry({ structured_payload: { facet: 'nonsense' }, content: 'our board' }),
      ),
    ).toBe('people');
  });

  it('maps procedural / working memory to "Working with Phil"', () => {
    expect(
      classifyMemoryFacet(entry({ memory_type: 'procedural', content: 'always cite sources' })),
    ).toBe('working');
    expect(classifyMemoryFacet(entry({ memory_type: 'working', content: 'x' }))).toBe('working');
  });

  it('classifies by content keywords', () => {
    expect(classifyMemoryFacet(entry({ content: 'We won a $50k grant from the foundation' }))).toBe(
      'funding',
    );
    expect(classifyMemoryFacet(entry({ content: 'After-school tutoring for ages 6-12' }))).toBe(
      'programs',
    );
    expect(classifyMemoryFacet(entry({ content: 'Maria Lopez is our board chair' }))).toBe(
      'people',
    );
    expect(
      classifyMemoryFacet(entry({ content: 'We serve unhoused families in the county' })),
    ).toBe('community');
    expect(
      classifyMemoryFacet(entry({ content: 'Our mission is to end hunger; EIN 12-3456789' })),
    ).toBe('identity');
  });

  it('prefers funding over community when both keywords appear', () => {
    expect(classifyMemoryFacet(entry({ content: 'A grant to serve the community' }))).toBe(
      'funding',
    );
  });

  it('reads structured hints (field/subject/tags) when content is thin', () => {
    expect(
      classifyMemoryFacet(
        entry({ content: 'n/a', structured_payload: { field: 'annual_budget' } }),
      ),
    ).toBe('funding');
    expect(
      classifyMemoryFacet(
        entry({ content: 'note', structured_payload: { tags: ['volunteer', 'onboarding'] } }),
      ),
    ).toBe('people');
  });

  it('falls back to identity for bare org memory and other for the unclassifiable', () => {
    expect(
      classifyMemoryFacet(entry({ memory_type: 'org', content: 'headquartered downtown-ish' })),
    ).toBe('identity');
    expect(classifyMemoryFacet(entry({ content: 'the weather was nice' }))).toBe('other');
  });
});

describe('groupEntriesByFacet', () => {
  it('groups in canonical order and drops empty facets', () => {
    const groups = groupEntriesByFacet([
      entry({ id: 'a', content: 'board member joined' }), // people
      entry({ id: 'b', content: 'received a grant' }), // funding
      entry({ id: 'c', content: 'another donor gift' }), // funding
    ]);
    expect(groups.map((g) => g.def.id)).toEqual(['people', 'funding']);
    const funding = groups.find((g) => g.def.id === 'funding');
    expect(funding?.entries.map((e) => e.id)).toEqual(['b', 'c']);
  });

  it('returns an empty array for no entries', () => {
    expect(groupEntriesByFacet([])).toEqual([]);
  });

  it('every facet id in MEMORY_FACETS is unique', () => {
    const ids = MEMORY_FACETS.map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
