/**
 * @module features/artifacts/compose/composeArtifact
 *
 * The composer: template + plan + resolved evidence -> a document tree.
 *
 * This is the piece the whole program was building toward, and its job is
 * narrower than "write the document". It lays down the STRUCTURE and every
 * sentence that asserts an org fact, each one sealed with a citation. What it
 * deliberately does not do is write prose. Phil does that, later, into the
 * paragraphs this leaves for it.
 *
 * WHY THE SPLIT. A model that writes the whole document also writes the
 * citations, which means the citation is only as trustworthy as the sentence it
 * is attached to. Composing the factual sentences deterministically from
 * resolved records inverts that: the figure comes from the row, the mark is
 * sealed against the row, and Phil's contribution is the connective language
 * around facts it did not choose. That is the same body/impact split the recipe
 * engine already makes, applied to a whole document.
 *
 * ABSENCE IS CONTENT. A `state-absence` section renders a real line saying the
 * workspace has nothing yet, and that line carries NO citation, because it is
 * not a claim about the org's work. Silently emitting an empty heading would let
 * a board report imply a program had no outcomes when nobody recorded any.
 *
 * Pure. No I/O, no React, no ProseMirror import: it emits the same plain JSON
 * shape `citationMarks.ts` reads, so the output can be verified without an
 * editor.
 */

import { CITATION_MARK, hashCitedText } from '../citations/citationMarks';
import { hashEvidenceValue } from '../evidence/evidenceVerdict';
import type { ArtifactTemplate } from '../templates/templates.generated';
import type { SectionPlan, TemplatePlan } from '../templates/templatePlan';

/** The resolved evidence the composer is allowed to quote, grouped by kind. */
export interface ComposableEvidence {
  ref: string;
  kind: string;
  label: string;
  value: unknown;
  unit: string | null;
}

/** A composed document, or a refusal with the reason a person can act on. */
export type ComposeResult =
  | { status: 'composed'; doc: Record<string, unknown>; citedRefs: string[] }
  | { status: 'blocked'; reason: string };

function text(value: string): Record<string, unknown> {
  return { type: 'text', text: value };
}

function heading(level: number, value: string): Record<string, unknown> {
  return { type: 'heading', attrs: { level }, content: [text(value)] };
}

function paragraph(content: Record<string, unknown>[]): Record<string, unknown> {
  return { type: 'paragraph', content };
}

/**
 * One cited fact sentence.
 *
 * The sentence is built from the record, then sealed against BOTH the text it
 * covers and the value it quotes, so the two axes the trust view reports on are
 * both live from the moment the document is written rather than being added
 * later. A citation composed here is `traceable` on first read, by construction.
 */
function citedFact(record: ComposableEvidence): Record<string, unknown> {
  const value =
    record.value === null || record.value === undefined ? 'not recorded' : String(record.value);
  const unit = record.unit ? ` ${record.unit}` : '';
  const sentence = `${record.label}: ${value}${unit}.`;
  return {
    type: 'text',
    text: sentence,
    marks: [
      {
        type: CITATION_MARK,
        attrs: {
          ref: record.ref,
          h: hashCitedText(sentence),
          v: hashEvidenceValue(record.value),
        },
      },
    ],
  };
}

/** The line a section shows when the workspace has nothing for it. */
function absenceLine(section: SectionPlan): Record<string, unknown> {
  const kinds = section.missingKinds.join(' or ');
  // Says what is missing and stays out of the way. No citation: this is a
  // statement about the workspace, not a claim about the nonprofit's work.
  return paragraph([
    text(
      kinds.length > 0
        ? `No ${kinds} data has been recorded for this period yet.`
        : 'Nothing has been recorded for this section yet.',
    ),
  ]);
}

/** An empty paragraph for Phil or a person to write into. */
function proseSlot(): Record<string, unknown> {
  return paragraph([]);
}

/**
 * Compose a document.
 *
 * @param template the system template.
 * @param plan     what `planTemplate` decided, given the evidence counts.
 * @param evidence resolved records the composer may quote, keyed by kind.
 */
export function composeArtifact(
  template: ArtifactTemplate,
  plan: TemplatePlan,
  evidence: Readonly<Record<string, ComposableEvidence[]>>,
): ComposeResult {
  if (plan.blocked) {
    const kinds = [
      ...new Set(plan.sections.filter((s) => s.outcome === 'block').flatMap((s) => s.missingKinds)),
    ];
    return {
      status: 'blocked',
      reason:
        kinds.length > 0
          ? `${template.title} needs ${kinds.join(' or ')} data before it can be written.`
          : `${template.title} needs data that is not in your workspace yet.`,
    };
  }

  const content: Record<string, unknown>[] = [heading(1, template.title)];
  const citedRefs: string[] = [];

  for (const section of plan.sections) {
    if (section.outcome === 'omit') continue;
    content.push(heading(2, section.heading));

    if (section.outcome === 'prose') {
      content.push(proseSlot());
      continue;
    }
    if (section.outcome === 'state-absence') {
      content.push(absenceLine(section));
      continue;
    }

    // fill: every record's cited sentence lands in ONE flowing paragraph, then
    // a slot for Phil's connective prose. The facts come first so the prose is
    // written AROUND evidence that already exists, never the other way round.
    //
    // ONE PARAGRAPH, NOT ONE PER FACT. That was the original shape, and it read
    // like an export: a stack of single-sentence lines with nothing to make it
    // read as a section a person wrote. Nothing here changes what a citation
    // covers or how it is sealed; `citedFact` still marks exactly one sentence
    // against exactly one record. Only the SHAPE OF THE DOCUMENT changes: those
    // sealed sentences now sit as siblings inside one paragraph node, separated
    // by a plain, unmarked space. `readCitationSpans` flushes its buffer on any
    // node that carries no citation (`citationMarks.ts`), so an uncited space
    // between two different refs can never bleed one citation's seal into the
    // other; each fact stays independently verifiable.
    //
    // This does not manufacture connective prose. There is still no "In
    // addition," no "Meanwhile," nothing invented to bridge two facts. A single
    // space is not narration, and adding one is the entire change: several
    // sentences a reader's eye can now take in as one paragraph, still exactly
    // as deterministic and exactly as cited as before.
    const declared = template.sections.find((s) => s.key === section.key)?.requires ?? [];
    const sentences: Record<string, unknown>[] = [];
    for (const kind of declared) {
      for (const record of evidence[kind] ?? []) {
        if (sentences.length > 0) sentences.push(text(' '));
        sentences.push(citedFact(record));
        citedRefs.push(record.ref);
      }
    }
    if (sentences.length > 0) content.push(paragraph(sentences));
    content.push(proseSlot());
  }

  return {
    status: 'composed',
    doc: { type: 'doc', content },
    citedRefs: [...new Set(citedRefs)],
  };
}
