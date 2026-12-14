import type { ReportNode } from '../reporting/types';

/**
 * The document's own outline: every heading in the saved document tree, in
 * order, with its level and text. The Studio's sections rail draws this, and
 * a click scrolls the editor to the matching heading. Pure over the snapshot
 * (a plain JSON tree), so it needs no editor to compute and is trivial to
 * test; the editor is only consulted to resolve a position on click.
 */
export interface OutlineEntry {
  /** Ordinal among headings, so two headings with the same text stay distinct. */
  index: number;
  level: number;
  text: string;
}

export function nodeText(node: ReportNode): string {
  if (typeof node.text === 'string') return node.text;
  return (node.content ?? []).map(nodeText).join('');
}

export function outlineOf(content: readonly ReportNode[]): OutlineEntry[] {
  const entries: OutlineEntry[] = [];
  for (const node of content) {
    if (node.type !== 'heading') continue;
    const level = Number(node.attrs?.level);
    const text = nodeText(node).trim();
    entries.push({
      index: entries.length,
      level: Number.isInteger(level) && level >= 1 ? level : 1,
      text: text || 'Untitled section',
    });
  }
  return entries;
}

/**
 * The document without the sections the export drawer left out. A section is
 * a heading and everything under it up to the next heading; anything before
 * the first heading is the report's opening and always stays. `omit` holds
 * outline indexes. When something was left out the copy ends with one plain
 * sentence saying so, because a reader of the file cannot see what is not
 * there and the saved version number on the page stays the same.
 */
export function withoutSections(
  content: readonly ReportNode[],
  omit: ReadonlySet<number>,
): ReportNode[] {
  if (!omit.size) return [...content];
  const kept: ReportNode[] = [];
  const omitted: string[] = [];
  let section = -1;
  let dropping = false;
  for (const node of content) {
    if (node.type === 'heading') {
      section += 1;
      dropping = omit.has(section);
      if (dropping) omitted.push(nodeText(node).trim() || 'Untitled section');
    }
    if (!dropping) kept.push(node);
  }
  if (omitted.length)
    kept.push({
      type: 'paragraph',
      content: [
        {
          type: 'text',
          text: `Sections left out of this export: ${omitted.join('; ')}. The saved version holds them.`,
        },
      ],
    });
  return kept;
}
