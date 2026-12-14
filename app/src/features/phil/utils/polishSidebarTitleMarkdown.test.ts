import { describe, expect, it } from 'vitest';
import { polishSidebarTitleMarkdownForDisplay } from './polishSidebarTitleMarkdown';

describe('polishSidebarTitleMarkdownForDisplay', () => {
  it('strips emphasis markers around labels', () => {
    expect(polishSidebarTitleMarkdownForDisplay('*Draft:* Designing programs')).toBe(
      'Draft: Designing programs',
    );
    expect(polishSidebarTitleMarkdownForDisplay('*Final selection:* Pick A')).toBe(
      'Final selection: Pick A',
    );
  });

  it('removes stray emphasis segments', () => {
    expect(polishSidebarTitleMarkdownForDisplay('Hello *world* today')).toBe('Hello world today');
  });
});
