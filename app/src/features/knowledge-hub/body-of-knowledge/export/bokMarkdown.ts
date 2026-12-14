/**
 * Deterministic Markdown serializer for the Body of Knowledge. Same input,
 * same output: `generatedAt` is injectable so tests golden-snapshot the
 * document. Sections with no facts are omitted. No donor identity fields can
 * appear because `BokFact` carries none by construction.
 */
import type { BokSection } from '../bokSections';

export interface BokMarkdownInput {
  orgName: string | null;
  aboutContent: string | null;
  sections: BokSection[];
  /** ISO timestamp stamped into the document header. */
  generatedAt: string;
}

function provenanceNote(provenance: 'provided' | 'inferred' | null | undefined): string {
  if (provenance === 'provided') return ' _(you told Phil)_';
  if (provenance === 'inferred') return ' _(Phil inferred this)_';
  return '';
}

export function buildBokMarkdown(input: BokMarkdownInput): string {
  const lines: string[] = [];
  const title = input.orgName
    ? `${input.orgName}: Organizational Knowledge`
    : 'Organizational Knowledge';
  lines.push(`# ${title}`);
  lines.push('');
  lines.push(`Generated ${input.generatedAt} via mindlight.studio.`);
  lines.push('');

  const about = (input.aboutContent || '').trim();
  if (about) {
    lines.push('## About');
    lines.push('');
    lines.push(about);
    lines.push('');
  }

  for (const section of input.sections) {
    if (section.facts.length === 0) continue;
    lines.push(`## ${section.heading}`);
    lines.push('');
    lines.push(`_${section.blurb}_`);
    lines.push('');
    for (const fact of section.facts) {
      const label = fact.label ? `**${fact.label}:** ` : '';
      lines.push(`- ${label}${fact.value}${provenanceNote(fact.provenance)}`);
    }
    lines.push('');
  }

  return `${lines.join('\n').trimEnd()}\n`;
}

/** Stable export filename (no spaces, safe for downloads). */
export function bokMarkdownFilename(orgName: string | null): string {
  const slug = (orgName || 'organization')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${slug || 'organization'}-body-of-knowledge.md`;
}
