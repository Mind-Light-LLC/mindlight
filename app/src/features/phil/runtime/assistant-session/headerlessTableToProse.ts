/**
 * Detect and unwrap headerless 2-column (or all-empty-header) table blocks that
 * the Edge `readRecordList` promoter synthesized from prose bullet lists
 * (`{ columns: ['', ''], rows: [[label, detail], ...] }`). Restores them to
 * clean markdown bullets instead of rendering an untitled "Summary table".
 */

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

/**
 * True when a `table` block has no column headers and no explicit caption/title.
 * Explicit structured tables and markdown pipe tables always carry real column
 * headers or an explicit caption/title, so they return false.
 */
export function isHeaderlessProseListTable(
  columns: readonly string[],
  caption?: unknown,
  title?: unknown,
): boolean {
  if (columns.length === 0) return false;
  if (isNonEmptyString(caption) || isNonEmptyString(title)) return false;
  return columns.every((c) => c.trim().length === 0);
}

/** Restore a headerless bullet-list table's rows back to a markdown bullet list. */
export function headerlessTableRowsToBulletMarkdown(rows: readonly (readonly string[])[]): string {
  return rows
    .map((row) => {
      const rawLead = (row[0] ?? '').trim();
      const lead = rawLead.replace(/^\*\*|\*\*$/g, '').trim();
      const rest = row
        .slice(1)
        .map((cell) => cell.trim())
        .filter((cell) => cell.length > 0)
        .join(' - ');
      if (lead && rest) return `- **${lead}**: ${rest}`;
      const single = rawLead || rest;
      return single ? `- ${single}` : '';
    })
    .filter((line) => line.length > 0)
    .join('\n');
}
