/**
 * renderText format fixture (tracker UI2): twelve shapes Phil writes, asserted by
 * structure (elements, nesting, text), never by snapshots of HTML strings.
 */
import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderStreamingText, renderText } from './renderText';

function draw(text: string): HTMLElement {
  const { container } = render(<div>{renderText(text)}</div>);
  return container;
}

const tags = (root: Element): string[] =>
  Array.from(root.children).map((child) => child.tagName.toLowerCase());

const prose = (root: HTMLElement): Element => {
  const el = root.firstElementChild?.firstElementChild;
  if (!el) throw new Error('renderText drew nothing');
  return el;
};

describe('renderText format fixture', () => {
  it('1. paragraphs become separate <p> elements, a single newline a <br>', () => {
    const root = draw('First paragraph.\n\n\n\nSecond line one\nline two.');
    expect(tags(prose(root))).toEqual(['p', 'p']);
    const second = prose(root).children[1];
    expect(second.querySelectorAll('br')).toHaveLength(1);
    expect(root.querySelector('br + br')).toBeNull();
  });

  it('2. a nested list nests a real <ul> inside its parent <li>', () => {
    const root = draw('- Grants\n  - Rose Hills\n  - Weingart\n- Donors');
    const list = prose(root).firstElementChild;
    expect(list?.tagName).toBe('UL');
    const items = list ? Array.from(list.children) : [];
    expect(items.map((li) => li.tagName)).toEqual(['LI', 'LI']);
    const nested = items[0].querySelector(':scope > ul');
    expect(nested?.children).toHaveLength(2);
    expect(nested?.textContent).toContain('Weingart');
    expect(root.textContent).not.toContain('•');
  });

  it('3. a numbered list is an <ol> that keeps its starting number', () => {
    const root = draw('3. Draft the narrative\n4. Attach the budget');
    const list = prose(root).firstElementChild;
    expect(list?.tagName).toBe('OL');
    expect(list?.getAttribute('start')).toBe('3');
    expect(list?.children).toHaveLength(2);
    expect(root.textContent).not.toMatch(/3\.\s*Draft/);
  });

  it('4. headings are h3/h4 elements, not bold body text', () => {
    const root = draw('## What the funder wants\nThe program.\n\n### Award details\nFour million.');
    expect(tags(prose(root))).toEqual(['h3', 'p', 'h4', 'p']);
    expect(root.querySelector('h3')?.textContent).toBe('What the funder wants');
    expect(root.textContent).not.toContain('#');
  });

  it('5. a pipe table is a real table, numbers right-aligned, "--" cells untouched', () => {
    const root = draw(
      'Three matches.\n\n| Funder | Amount | Note |\n| --- | --- | --- |\n| Rose Hills | $25,000 | -- |\n| Weingart | $40,000 | renews |',
    );
    const table = root.querySelector('table');
    expect(table).not.toBeNull();
    expect(table?.querySelectorAll('thead th')).toHaveLength(3);
    const firstRow = table?.querySelectorAll('tbody tr')[0];
    expect(table?.querySelectorAll('tbody tr')).toHaveLength(2);
    expect(firstRow?.children[1].className).not.toBe(firstRow?.children[0].className);
    expect(firstRow?.children[2].textContent).toBe('--');
    expect(table?.getAttribute('style')).toBeNull();
  });

  it('6. a code fence is <pre><code> with its text verbatim, markdown inside ignored', () => {
    const root = draw('Run this:\n\n```bash\nnpm run **build** -- --x\n```\n\nDone.');
    const pre = root.querySelector('pre');
    expect(pre?.firstElementChild?.tagName).toBe('CODE');
    expect(pre?.textContent).toBe('npm run **build** -- --x');
    expect(pre?.querySelector('strong')).toBeNull();
    expect(tags(prose(root))).toEqual(['p', 'pre', 'p']);
  });

  it('7. a blockquote wraps its paragraph', () => {
    const root = draw('> The board approved the budget.\n> Unanimously.');
    const quote = prose(root).firstElementChild;
    expect(quote?.tagName).toBe('BLOCKQUOTE');
    expect(quote?.querySelector('p')?.textContent).toContain('Unanimously.');
  });

  it('8. inline code is <code> and keeps asterisks literal', () => {
    const root = draw('Set `fund_class = *restricted*` first.');
    expect(root.querySelector('p > code')?.textContent).toBe('fund_class = *restricted*');
    expect(root.querySelector('em')).toBeNull();
  });

  it('9. bold, italics and strikethrough nest correctly at the edges', () => {
    const root = draw('**Bold with *italic* inside**, _under_, ~~gone~~ and snake_case_name.');
    expect(root.querySelector('strong')?.querySelector('em')?.textContent).toBe('italic');
    expect(root.querySelectorAll('em')).toHaveLength(2);
    expect(root.querySelector('del')?.textContent).toBe('gone');
    expect(root.textContent).toContain('snake_case_name');
    expect(root.textContent).not.toContain('**');
  });

  it('10. links: external opens a new tab, internal routes only to known destinations', () => {
    const listener = vi.fn();
    window.addEventListener('phil-ui-action', listener);
    const root = draw(
      'See [grants.gov](https://grants.gov/search), [your pipeline](/dashboard/grants), [the roadmap](/dashboard/roadmap) and [x](javascript:alert(1)).',
    );
    const external = root.querySelector('a');
    expect(external?.getAttribute('href')).toBe('https://grants.gov/search');
    expect(external?.getAttribute('target')).toBe('_blank');
    expect(external?.getAttribute('rel')).toContain('noopener');
    const internal = root.querySelector('button[data-mode-key]');
    expect(internal?.getAttribute('data-mode-key')).toBe('grants');
    if (internal) fireEvent.click(internal);
    const event = listener.mock.calls[0]?.[0] as CustomEvent | undefined;
    expect(event?.detail.action).toMatchObject({
      type: 'navigate_mode',
      modeKey: 'grants',
      label: 'your pipeline',
    });
    // "roadmap" contains "map", which the old substring router sent to the map.
    expect(root.querySelectorAll('a, button')).toHaveLength(2);
    expect(root.textContent).toContain('the roadmap');
    expect(root.querySelector('[href^="javascript"]')).toBeNull();
    window.removeEventListener('phil-ui-action', listener);
  });

  it('11. "2 * 3 * 4" stays arithmetic, not italics', () => {
    const root = draw('The total is 2 * 3 * 4 = 24, and a*b stays too.');
    expect(root.querySelector('em')).toBeNull();
    expect(root.textContent).toContain('2 * 3 * 4 = 24');
  });

  it('12. citation markers are stripped on the finalized path, not only while streaming', () => {
    const root = draw(
      '**Urban Canopy** served 120 people [program:5de0fd37-8632-4446-ba59-e8bce4fd629d].',
    );
    expect(root.textContent).toBe('Urban Canopy served 120 people.');
  });

  it('draws verifier prefixes as chips at the start of a paragraph or item', () => {
    const root = draw(
      'Evidence gap: no 990 on file for 2024.\n\n- Proposal: ask the board.\n- General guidance: file by May.\n\nSee the Proposal: section.',
    );
    const chips = Array.from(root.querySelectorAll('[data-verifier-label]'));
    expect(chips.map((chip) => chip.textContent)).toEqual([
      'Evidence gap',
      'Proposal',
      'General guidance',
    ]);
    expect(root.querySelector('p')?.textContent).toBe('Evidence gapno 990 on file for 2024.');
    expect(root.textContent).toContain('See the Proposal: section.');
  });

  it('while streaming, never draws a half bold run or a half table', () => {
    const { container } = render(
      <div>{renderStreamingText('Done.\n\nThe lead is **Urban Can\n\n| A | B |\n| --- |')}</div>,
    );
    expect(container.textContent).not.toContain('**');
    expect(container.querySelector('table')).toBeNull();
    expect(container.textContent).toContain('Done.');
  });

  it('never turns model text into markup', () => {
    const root = draw('hello <script>window.__pwned = 1</script> <img src=x onerror=alert(1)>');
    expect(root.querySelector('script, img')).toBeNull();
    expect(root.textContent).toContain('hello');
  });

  it('renders leaked mindlight.studio/dashboard URLs cleanly without breaking external links', () => {
    const listener = vi.fn();
    window.addEventListener('phil-ui-action', listener);
    const root = draw(
      'Check https://mindlight.studio/dashboard?tab=grants&filter=active or https://mindlight.studio/dashboard?foo=bar and https://grants.gov/search?q=youth.',
    );
    expect(root.textContent).not.toContain('mindlight.studio/dashboard');
    expect(root.textContent).toContain('Open Grants');
    expect(root.textContent).toContain('Mind Light dashboard');

    const internalButton = root.querySelector('button[data-mode-key="grants"]');
    expect(internalButton?.textContent).toBe('Open Grants');
    if (internalButton) fireEvent.click(internalButton);
    const event = listener.mock.calls[0]?.[0] as CustomEvent | undefined;
    expect(event?.detail.action).toMatchObject({
      type: 'navigate_mode',
      modeKey: 'grants',
      label: 'Open Grants',
    });

    const externalLink = root.querySelector('a');
    expect(externalLink?.getAttribute('href')).toBe('https://grants.gov/search?q=youth');
    expect(externalLink?.getAttribute('target')).toBe('_blank');
    window.removeEventListener('phil-ui-action', listener);
  });
});
