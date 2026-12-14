import type { ApiOperation, ApiReferenceGroup } from './referenceTypes';

function haystack(op: ApiOperation): string {
  return [
    op.method,
    op.path,
    op.tag,
    op.summary,
    op.description,
    ...op.params.map((p) => `${p.name} ${p.description}`),
  ]
    .join(' ')
    .toLowerCase();
}

/**
 * The reference groups whose operations match every word of the query, in
 * order. An empty query returns everything; a group with no match is dropped.
 */
export function filterReference(
  groups: readonly ApiReferenceGroup[],
  query: string,
): ApiReferenceGroup[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [...groups];
  return groups
    .map((group) => ({
      tag: group.tag,
      operations: group.operations.filter((op) => {
        const text = haystack(op);
        return words.every((w) => text.includes(w));
      }),
    }))
    .filter((group) => group.operations.length > 0);
}

/** A stable anchor id for a reference group heading. */
export function groupAnchor(tag: string): string {
  return `ref-${tag.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
}
