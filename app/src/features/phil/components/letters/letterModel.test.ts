import { describe, it, expect } from 'vitest';
import { letterModelFromMessage, letterMarkdownToHtml, titleFromSlug } from './letterModel';

const recipeLetter = {
  role: 'assistant',
  content: 'Dear Maria,\n\nThank you for your **$500** gift.\n\nWarmly,\nThe team',
  draftAction: { kind: 'recipe_output', slug: 'thank-you-letter', title: 'Thank-you letter' },
  messageId: 'm1',
};

describe('letterModelFromMessage', () => {
  it('detects a recipe letter and builds the model', () => {
    const letter = letterModelFromMessage(recipeLetter);
    expect(letter).not.toBeNull();
    expect(letter?.slug).toBe('thank-you-letter');
    expect(letter?.title).toBe('Thank-you letter');
    expect(letter?.id).toBe('m1');
    expect(letter?.bodyHtml).toContain('<strong>$500</strong>');
    expect(letter?.bodyHtml).toContain('<p>');
  });

  it('derives a title from the slug when none is provided', () => {
    const letter = letterModelFromMessage({
      role: 'assistant',
      content: 'Body text here.',
      draftAction: { kind: 'recipe_output', slug: 'appeal-letter' },
    });
    expect(letter?.title).toBe('Appeal letter');
  });

  it('returns null for non-letter rows', () => {
    expect(
      letterModelFromMessage({ role: 'assistant', content: 'hi', draftAction: null }),
    ).toBeNull();
    expect(
      letterModelFromMessage({
        role: 'user',
        content: 'hi',
        draftAction: { kind: 'recipe_output', slug: 'x' },
      }),
    ).toBeNull();
    expect(
      letterModelFromMessage({
        role: 'assistant',
        content: '',
        draftAction: { kind: 'recipe_output', slug: 'x' },
      }),
    ).toBeNull();
    expect(letterModelFromMessage(null)).toBeNull();
  });

  it('does not offer edit while the row is still streaming', () => {
    expect(letterModelFromMessage({ ...recipeLetter, streamingJobId: 'job-1' })).toBeNull();
  });
});

describe('letterMarkdownToHtml', () => {
  it('escapes raw HTML and cannot inject markup', () => {
    const html = letterMarkdownToHtml('Hello <script>alert(1)</script> world');
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('renders headings, lists and paragraphs', () => {
    const html = letterMarkdownToHtml('# Heading\n\n- one\n- two\n\nA paragraph.');
    expect(html).toContain('<h2>Heading</h2>');
    expect(html).toContain('<ul>');
    expect(html).toContain('<li>one</li>');
    expect(html).toContain('<p>A paragraph.</p>');
  });

  it('renders ordered lists', () => {
    const html = letterMarkdownToHtml('1. first\n2. second');
    expect(html).toContain('<ol>');
    expect(html).toContain('<li>first</li>');
    expect(html).toContain('<li>second</li>');
  });
});

describe('titleFromSlug', () => {
  it('humanizes a slug', () => {
    expect(titleFromSlug('board-agenda')).toBe('Board agenda');
    expect(titleFromSlug('')).toBe('Letter');
  });
});
