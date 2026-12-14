import { describe, expect, it } from 'vitest';
import {
  CITATION_MARK,
  citationAttrs,
  citationIntegrity,
  citedRefs,
  hashCitedText,
  isCitationIntact,
  normalizeCitedText,
  readCitationSpans,
} from './citationMarks';

/** A cited text node. */
function cited(text: string, ref: string, h?: string) {
  return {
    type: 'text',
    text,
    marks: [{ type: CITATION_MARK, attrs: { ref, h: h ?? hashCitedText(text) } }],
  };
}

function plain(text: string) {
  return { type: 'text', text };
}

function doc(...content: unknown[]) {
  return { type: 'doc', content: [{ type: 'paragraph', content }] };
}

describe('normalizeCitedText', () => {
  it('collapses whitespace so reflow is not a content change', () => {
    expect(normalizeCitedText('we  served\n412   people ')).toBe('we served 412 people');
  });
});

describe('hashCitedText', () => {
  it('is stable and whitespace-insensitive', () => {
    expect(hashCitedText('we served 412 people')).toBe(hashCitedText('we  served\n412 people'));
  });

  it('changes when a number changes, which is the case that matters', () => {
    expect(hashCitedText('we served 412 people')).not.toBe(hashCitedText('we served 500 people'));
  });

  it('is case sensitive, because case can carry meaning', () => {
    expect(hashCitedText('no shortfall')).not.toBe(hashCitedText('No shortfall'));
  });

  it('stays a 32-bit value across a long input', () => {
    const hash = hashCitedText('lorem ipsum '.repeat(500));
    expect(Number.parseInt(hash, 36)).toBeLessThanOrEqual(0xffffffff);
    expect(Number.parseInt(hash, 36)).toBeGreaterThanOrEqual(0);
  });
});

describe('isCitationIntact', () => {
  it('holds while the text is unchanged and breaks when it is edited', () => {
    const attrs = citationAttrs('outcome:abc', 'we served 412 people');
    expect(isCitationIntact(attrs, 'we served 412 people')).toBe(true);
    expect(isCitationIntact(attrs, 'we served 500 people')).toBe(false);
  });
});

describe('readCitationSpans', () => {
  it('reads a single cited span', () => {
    const spans = readCitationSpans(doc(cited('we served 412 people', 'outcome:abc')));
    expect(spans).toHaveLength(1);
    expect(spans[0].ref).toBe('outcome:abc');
    expect(spans[0].intact).toBe(true);
  });

  it('JOINS consecutive nodes carrying the same citation', () => {
    // This is the case that breaks a naive implementation: ProseMirror splits a
    // text node wherever another mark starts, so one cited sentence with a bold
    // word inside is three nodes. Hashing them separately would report stale on
    // a sentence nobody touched.
    const full = 'we served 412 people';
    const h = hashCitedText(full);
    const spans = readCitationSpans(
      doc(
        cited('we served ', 'outcome:abc', h),
        cited('412', 'outcome:abc', h),
        cited(' people', 'outcome:abc', h),
      ),
    );
    expect(spans).toHaveLength(1);
    expect(spans[0].text).toBe(full);
    expect(spans[0].intact).toBe(true);
  });

  it('does NOT join across a different citation', () => {
    const spans = readCitationSpans(
      doc(cited('served 412', 'outcome:a'), cited(' spent $5k', 'outcome:b')),
    );
    expect(spans.map((s) => s.ref)).toEqual(['outcome:a', 'outcome:b']);
  });

  it('does NOT join across uncited text between two same-ref spans', () => {
    const spans = readCitationSpans(
      doc(
        cited('served 412', 'outcome:a'),
        plain(' and, separately, '),
        cited('spent $5k', 'outcome:a'),
      ),
    );
    expect(spans).toHaveLength(2);
  });

  it('reports a span stale once its text is edited under the mark', () => {
    const stale = {
      type: 'text',
      text: 'we served 500 people',
      marks: [
        {
          type: CITATION_MARK,
          attrs: { ref: 'outcome:abc', h: hashCitedText('we served 412 people') },
        },
      ],
    };
    const spans = readCitationSpans(doc(stale));
    expect(spans[0].intact).toBe(false);
  });

  it('finds citations nested in lists and blockquotes', () => {
    const nested = {
      type: 'doc',
      content: [
        {
          type: 'bulletList',
          content: [
            {
              type: 'listItem',
              content: [{ type: 'paragraph', content: [cited('412 served', 'outcome:abc')] }],
            },
          ],
        },
      ],
    };
    expect(readCitationSpans(nested)).toHaveLength(1);
  });

  it('ignores marks that are not citations, and citations missing attrs', () => {
    const messy = doc(
      { type: 'text', text: 'bold', marks: [{ type: 'bold' }] },
      { type: 'text', text: 'no ref', marks: [{ type: CITATION_MARK, attrs: { h: 'x' } }] },
      { type: 'text', text: 'no hash', marks: [{ type: CITATION_MARK, attrs: { ref: 'r' } }] },
    );
    expect(readCitationSpans(messy)).toEqual([]);
  });

  it('never throws on a malformed tree', () => {
    expect(readCitationSpans(null)).toEqual([]);
    expect(readCitationSpans({ type: 'doc' })).toEqual([]);
    expect(readCitationSpans({ type: 'doc', content: [null, 7, 'x'] })).toEqual([]);
  });
});

describe('citationIntegrity', () => {
  it('summarizes intact against stale and lists the stale refs once', () => {
    const staleNode = {
      type: 'text',
      text: 'edited',
      marks: [{ type: CITATION_MARK, attrs: { ref: 'outcome:bad', h: hashCitedText('original') } }],
    };
    const result = citationIntegrity(
      doc(cited('good one', 'outcome:ok'), plain(' | '), staleNode, plain(' | '), staleNode),
    );
    expect(result).toEqual({
      total: 3,
      intact: 1,
      stale: 2,
      staleRefs: ['outcome:bad'],
    });
  });

  it('reports an empty document as trivially intact', () => {
    expect(citationIntegrity({ type: 'doc', content: [] })).toEqual({
      total: 0,
      intact: 0,
      stale: 0,
      staleRefs: [],
    });
  });
});

describe('citedRefs', () => {
  it('returns distinct refs including stale ones', () => {
    const staleNode = {
      type: 'text',
      text: 'edited',
      marks: [{ type: CITATION_MARK, attrs: { ref: 'outcome:bad', h: 'nope' } }],
    };
    expect(citedRefs(doc(cited('a', 'outcome:a'), plain('|'), staleNode)).sort()).toEqual([
      'outcome:a',
      'outcome:bad',
    ]);
  });
});
