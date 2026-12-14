/**
 * Narrative parser: the regression proof that the document renders as a page rather
 * than as literal Markdown. The bug these pin: `content` is Markdown, and the About
 * card dumped it into a pre-wrap paragraph, so users saw '#' and '-' on screen.
 */
import { describe, expect, it } from 'vitest';
import { parseBlocks, parseMarkdownSections, parseNarrativeDocument } from './narrativeDoc';

/** Byte-for-byte what buildMemoryDocumentFromEntries writes (server-side). */
const REAL_DOC = [
  '# What Mind Light knows about us',
  '',
  'This is the canonical memory document for this workspace.',
  '',
  '## Known facts',
  '',
  '- Board meets the second Tuesday of each month at 5pm IST.',
  '- Our preferred funders are Ford Foundation and Skoll Foundation.',
  '',
  '## Things not to save',
  '',
  '- Add anything Phil should keep out of durable memory.',
].join('\n');

/** The real structured_sections blob observed in prod (body is STILL markdown). */
const REAL_STRUCTURED = {
  compiledFrom: 'phil_memory_entries',
  sections: [
    {
      id: 'known_facts',
      title: 'Known facts',
      body: '- Board meets the second Tuesday of each month at 5pm IST. Our FY ends March 31.\n- Our preferred funders are Ford Foundation and Skoll Foundation.',
    },
  ],
};

/** Every string a user would ever see, flattened. */
function visibleText(sections: ReturnType<typeof parseNarrativeDocument>): string {
  return sections
    .flatMap((section) => [
      section.title,
      ...section.blocks.flatMap((block) => (block.kind === 'list' ? block.items : [block.text])),
    ])
    .join(' | ');
}

describe('parseNarrativeDocument', () => {
  it('never leaks markdown syntax into user-visible text', () => {
    const text = visibleText(parseNarrativeDocument({ content: REAL_DOC }));
    expect(text).not.toMatch(/(^|\s)#/);
    expect(text).not.toMatch(/(^|\s)-\s/);
    expect(text).toContain('Board meets the second Tuesday');
  });

  it('prefers structured_sections and still strips its markdown bullets', () => {
    const sections = parseNarrativeDocument({
      content: REAL_DOC,
      structured_sections: REAL_STRUCTURED,
    });
    // Structured wins: the content path would have produced two sections, not one.
    expect(sections).toHaveLength(1);
    expect(sections[0].title).toBe('Known facts');
    expect(sections[0].blocks).toEqual([
      {
        kind: 'list',
        items: [
          'Board meets the second Tuesday of each month at 5pm IST. Our FY ends March 31.',
          'Our preferred funders are Ford Foundation and Skoll Foundation.',
        ],
      },
    ]);
    expect(visibleText(sections)).not.toContain('- ');
  });

  it('falls back to content when structured_sections is the default empty jsonb', () => {
    for (const empty of [{}, null, undefined, { sections: [] }, 'garbage', 42]) {
      const sections = parseNarrativeDocument({ content: REAL_DOC, structured_sections: empty });
      // The leading untitled section is the H1 preamble prose, which is kept on purpose.
      expect(sections.map((s) => s.title)).toEqual(['', 'Known facts', 'Things not to save']);
    }
  });

  it('drops the H1 document title but keeps its preamble prose', () => {
    const sections = parseNarrativeDocument({ content: REAL_DOC });
    expect(visibleText(sections)).not.toContain('What Mind Light knows about us');
    expect(visibleText(sections)).toContain('This is the canonical memory document');
  });

  it('returns [] for an empty or absent document rather than a hollow section', () => {
    expect(parseNarrativeDocument({ content: '' })).toEqual([]);
    expect(parseNarrativeDocument({ content: '   \n  ' })).toEqual([]);
    expect(parseNarrativeDocument({})).toEqual([]);
    expect(parseNarrativeDocument({ content: null })).toEqual([]);
  });

  it('never throws on a malformed structured_sections blob', () => {
    expect(() =>
      parseNarrativeDocument({ content: REAL_DOC, structured_sections: { sections: [null, 7] } }),
    ).not.toThrow();
  });
});

describe('parseBlocks', () => {
  it('groups consecutive bullets into one list and keeps prose separate', () => {
    expect(parseBlocks('Intro line.\n\n- one\n- two\n\nOutro line.')).toEqual([
      { kind: 'prose', text: 'Intro line.' },
      { kind: 'list', items: ['one', 'two'] },
      { kind: 'prose', text: 'Outro line.' },
    ]);
  });

  it('accepts the bullet characters a human might type', () => {
    expect(parseBlocks('- a\n* b\n+ c')).toEqual([{ kind: 'list', items: ['a', 'b', 'c'] }]);
  });

  it('joins wrapped prose lines into one paragraph', () => {
    expect(parseBlocks('one\ntwo')).toEqual([{ kind: 'prose', text: 'one two' }]);
  });

  it('demotes a hand-typed nested heading to prose without its hashes', () => {
    expect(parseBlocks('### Notes')).toEqual([{ kind: 'prose', text: 'Notes' }]);
  });

  it('drops an empty bullet rather than rendering a blank item', () => {
    expect(parseBlocks('- \n- real')).toEqual([{ kind: 'list', items: ['real'] }]);
  });
});

describe('parseMarkdownSections', () => {
  it('splits on h2 and slugs an id from the title', () => {
    const sections = parseMarkdownSections('## Known facts\n\n- a');
    expect(sections[0].id).toBe('known_facts');
  });

  it('keeps prose that appears before any heading', () => {
    const sections = parseMarkdownSections('Loose intro.\n\n## After\n\n- x');
    expect(sections[0].blocks).toEqual([{ kind: 'prose', text: 'Loose intro.' }]);
    expect(sections[1].title).toBe('After');
  });
});
