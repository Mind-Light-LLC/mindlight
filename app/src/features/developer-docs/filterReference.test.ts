import { describe, expect, it } from 'vitest';
import { filterReference, groupAnchor } from './filterReference';
import type { ApiReferenceGroup } from './referenceTypes';

const GROUPS: ApiReferenceGroup[] = [
  {
    tag: 'Grants & Awards',
    operations: [
      {
        id: 'list-grants',
        method: 'GET',
        path: '/v1/grants',
        tag: 'Grants & Awards',
        summary: 'List grants',
        description: 'Returns open grant applications.',
        scope: 'mcp:read',
        params: [
          { name: 'limit', in: 'query', type: 'number', required: false, description: 'Max rows' },
        ],
        curl: 'curl /v1/grants',
      },
    ],
  },
  {
    tag: 'Programs',
    operations: [
      {
        id: 'list-programs',
        method: 'GET',
        path: '/v1/programs',
        tag: 'Programs',
        summary: 'List programs',
        description: 'Returns active programs.',
        scope: 'mcp:read',
        params: [],
        curl: 'curl /v1/programs',
      },
    ],
  },
];

describe('filterReference', () => {
  it('returns all groups for empty query and filters by multi-word match', () => {
    expect(filterReference(GROUPS, '   ')).toHaveLength(2);
    const filtered = filterReference(GROUPS, 'grants limit');
    expect(filtered).toHaveLength(1);
    expect(filtered[0].operations.map((o) => o.id)).toEqual(['list-grants']);
    expect(filterReference(GROUPS, 'nonexistent')).toEqual([]);
  });

  it('produces stable lowercase slug anchors', () => {
    expect(groupAnchor('Grants & Awards')).toBe('ref-grants-awards');
  });
});
