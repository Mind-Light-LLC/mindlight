import { describe, expect, it } from 'vitest';
import { outlineOf, withoutSections } from './outline';

describe('outlineOf', () => {
  it('lists headings in order with level and text, skipping everything else', () => {
    const outline = outlineOf([
      { type: 'paragraph', content: [{ type: 'text', text: 'intro' }] },
      { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Outcomes' }] },
      {
        type: 'heading',
        attrs: { level: 2 },
        content: [
          { type: 'text', text: 'Meals ' },
          { type: 'text', text: 'delivered', marks: [{ type: 'bold' }] },
        ],
      },
      { type: 'reportMetric', attrs: { metricId: 'm1' } },
      { type: 'heading', attrs: { level: 3 } },
    ]);
    expect(outline).toEqual([
      { index: 0, level: 1, text: 'Outcomes' },
      { index: 1, level: 2, text: 'Meals delivered' },
      { index: 2, level: 3, text: 'Untitled section' },
    ]);
  });

  it('treats a heading without a usable level as level 1', () => {
    expect(outlineOf([{ type: 'heading', content: [{ type: 'text', text: 'A' }] }])).toEqual([
      { index: 0, level: 1, text: 'A' },
    ]);
  });

  it('is empty for an empty body', () => {
    expect(outlineOf([])).toEqual([]);
  });
});

describe('withoutSections', () => {
  const heading = (text: string) => ({
    type: 'heading',
    attrs: { level: 2 },
    content: [{ type: 'text', text }],
  });
  const para = (text: string) => ({ type: 'paragraph', content: [{ type: 'text', text }] });
  const doc = [
    para('Opening'),
    heading('Outcomes'),
    para('Meals delivered.'),
    heading('Budget'),
    { type: 'reportMetric', attrs: { metricId: 'spent' } },
    heading('Appendix'),
    para('Attached.'),
  ];

  it('keeps the opening, drops each named section with everything under it, and says so', () => {
    const kept = withoutSections(doc, new Set([1]));
    expect(kept.map((n) => n.type)).toEqual([
      'paragraph',
      'heading',
      'paragraph',
      'heading',
      'paragraph',
      'paragraph',
    ]);
    expect(JSON.stringify(kept)).not.toContain('reportMetric');
    expect(JSON.stringify(kept.at(-1))).toContain('Sections left out of this export: Budget.');
    expect(JSON.stringify(withoutSections(doc, new Set([0, 2])).at(-1))).toContain(
      'Outcomes; Appendix',
    );
  });

  it('returns a plain copy when nothing is left out and never mutates the input', () => {
    const original = JSON.parse(JSON.stringify(doc));
    const kept = withoutSections(doc, new Set());
    expect(kept).toEqual(doc);
    expect(kept).not.toBe(doc);
    withoutSections(doc, new Set([0, 1, 2]));
    expect(doc).toEqual(original);
  });
});
