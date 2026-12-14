/**
 * Narrative document parser: turns the stored memory document into a structured
 * section model the UI can render as a page instead of dumping as text.
 *
 * WHY THIS EXISTS. `phil_memory_documents.content` is Markdown, authored server-side
 * by `buildMemoryDocumentFromEntries` ('# What Mind Light knows about us', '## Known
 * facts', '- fact'). The About card rendered that string into a single `pre-wrap`
 * paragraph, so the hash marks and hyphens showed up literally: the "it looks like
 * raw markdown" problem. `structured_sections` is written alongside it and was never
 * read by anything, but its section bodies are STILL Markdown bullets, so reading it
 * naively does not fix the symptom either. Both paths therefore land here.
 *
 * Pure and deterministic: no clock, no I/O, no React. Parsing is intentionally
 * MINIMAL, not a Markdown engine. We own the writer, so we only handle the shapes it
 * actually emits (ATX headings and hyphen bullets) plus enough tolerance for a human
 * editing the document by hand in the textarea. Anything we do not recognize stays
 * prose, which is the safe direction: worst case a line renders as a plain sentence.
 */

/** A run of body content inside a section. */
export type NarrativeBlock = { kind: 'prose'; text: string } | { kind: 'list'; items: string[] };

/** One rendered section of the narrative document. */
export interface NarrativeSection {
  id: string;
  title: string;
  blocks: NarrativeBlock[];
}

/** The stored `structured_sections` shape (jsonb; defaults to `{}`, so guard hard). */
interface StoredSection {
  id?: unknown;
  title?: unknown;
  body?: unknown;
}

// A bullet marker followed by content, OR a bare marker on its own line (a half-typed
// bullet). The bare case must still count as a bullet: falling through to prose would
// render a lone '-' as a sentence, which is the very artifact we are removing.
const BULLET = /^\s*[-*+](\s+|$)/;
const HEADING = /^\s*(#{1,6})\s+(.*)$/;

const text = (value: unknown): string => (typeof value === 'string' ? value : '');

/** Slug for a section id when the stored row has none. Stable, no clock. */
function slugify(value: string, fallback: string): string {
  const slug = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return slug.length > 0 ? slug : fallback;
}

/**
 * Parse one section body into blocks. Consecutive bullets collapse into a single
 * list; everything else accumulates as prose paragraphs. Blank lines break a run.
 */
export function parseBlocks(body: string): NarrativeBlock[] {
  const blocks: NarrativeBlock[] = [];
  let list: string[] = [];
  let prose: string[] = [];

  const flushList = () => {
    if (list.length > 0) blocks.push({ kind: 'list', items: list });
    list = [];
  };
  const flushProse = () => {
    if (prose.length > 0) blocks.push({ kind: 'prose', text: prose.join(' ') });
    prose = [];
  };

  for (const raw of body.split('\n')) {
    const line = raw.trim();
    if (line.length === 0) {
      flushList();
      flushProse();
      continue;
    }
    if (BULLET.test(line)) {
      flushProse();
      const item = line.replace(BULLET, '').trim();
      if (item.length > 0) list.push(item);
      continue;
    }
    flushList();
    // A stray heading inside a body is demoted to prose rather than shown with its
    // hashes: the writer never nests headings, so this only guards hand edits.
    prose.push(line.replace(HEADING, '$2'));
  }
  flushList();
  flushProse();
  return blocks;
}

/** Parse the Markdown `content` fallback into sections split on `##` headings. */
export function parseMarkdownSections(content: string): NarrativeSection[] {
  const sections: NarrativeSection[] = [];
  let title = '';
  let buffer: string[] = [];
  let index = 0;

  const flush = () => {
    const body = buffer.join('\n').trim();
    // Drop the document's own H1 preamble when it carried no body of its own.
    if (title.length === 0 && body.length === 0) return;
    sections.push({
      id: slugify(title, `section_${index}`),
      title,
      blocks: parseBlocks(body),
    });
    index += 1;
    buffer = [];
  };

  for (const raw of content.split('\n')) {
    const heading = raw.match(HEADING);
    // `#` is the document title, not a section; `##`+ starts a section.
    if (heading && heading[1].length === 1) continue;
    if (heading) {
      flush();
      title = heading[2].trim();
      continue;
    }
    buffer.push(raw);
  }
  flush();
  return sections.filter((section) => section.title.length > 0 || section.blocks.length > 0);
}

/**
 * The single entry point. Prefers the stored `structured_sections`, falls back to
 * parsing `content` as Markdown, and returns [] when there is genuinely nothing.
 * Never throws: a malformed jsonb blob degrades to the content path.
 */
export function parseNarrativeDocument(input: {
  content?: string | null;
  structured_sections?: unknown;
}): NarrativeSection[] {
  const stored = input.structured_sections;
  const rows =
    stored &&
    typeof stored === 'object' &&
    Array.isArray((stored as { sections?: unknown }).sections)
      ? ((stored as { sections: unknown[] }).sections as StoredSection[])
      : null;

  if (rows && rows.length > 0) {
    const sections = rows
      // jsonb is untrusted: an element can be null or a scalar, and reading .title off
      // null throws. Drop anything that is not an object before touching it.
      .filter((row): row is StoredSection => Boolean(row) && typeof row === 'object')
      .map((row, i) => {
        const title = text(row.title).trim();
        return {
          id: text(row.id).trim() || slugify(title, `section_${i}`),
          title,
          blocks: parseBlocks(text(row.body)),
        };
      })
      .filter((section) => section.title.length > 0 || section.blocks.length > 0);
    if (sections.length > 0) return sections;
  }

  const content = text(input.content).trim();
  return content.length > 0 ? parseMarkdownSections(content) : [];
}
