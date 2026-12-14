import { describe, expect, it } from 'vitest';
import {
  headerlessTableRowsToBulletMarkdown,
  isHeaderlessProseListTable,
} from './headerlessTableToProse';

describe('headerlessTableToProse', () => {
  it('detects all-empty-header tables without caption or title', () => {
    expect(isHeaderlessProseListTable(['', ''])).toBe(true);
    expect(isHeaderlessProseListTable(['  ', '\t'])).toBe(true);
    expect(isHeaderlessProseListTable([])).toBe(false);
    expect(isHeaderlessProseListTable(['Grant', 'Deadline'])).toBe(false);
    expect(isHeaderlessProseListTable(['', ''], 'Open grants')).toBe(false);
    expect(isHeaderlessProseListTable(['', ''], undefined, 'Summary')).toBe(false);
  });

  it('unwraps headerless rows into clean markdown bullets', () => {
    expect(
      headerlessTableRowsToBulletMarkdown([
        ['**Grants**', 'Review upcoming deadlines'],
        ['Donors', 'Clean duplicate contacts', 'Export list'],
        ['Single item'],
        ['', '   '],
      ]),
    ).toBe(
      [
        '- **Grants**: Review upcoming deadlines',
        '- **Donors**: Clean duplicate contacts - Export list',
        '- Single item',
      ].join('\n'),
    );
  });
});
