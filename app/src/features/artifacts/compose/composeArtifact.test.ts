import { describe, expect, it } from 'vitest';
import { composeArtifact, type ComposableEvidence } from './composeArtifact';
import { planTemplate } from '../templates/templatePlan';
import { citationIntegrity, readCitationSpans } from '../citations/citationMarks';
import { assessCitation, hashEvidenceValue } from '../evidence/evidenceVerdict';
import type { ArtifactTemplate } from '../templates/templates.generated';
import type { EvidenceRecord } from '@api';

const outcome = (id: string, label: string, value: number): ComposableEvidence => ({
  ref: `outcome:${id}`,
  kind: 'outcome',
  label,
  value,
  unit: 'people',
});

function template(sections: ArtifactTemplate['sections']): ArtifactTemplate {
  return {
    slug: 't',
    title: 'Board report',
    goal: 'g',
    workspace: 'team',
    sector: null,
    version: '1.0.0',
    sections,
  };
}

const section = (over: Partial<ArtifactTemplate['sections'][number]>) => ({
  key: 'k',
  heading: 'H',
  requires: [] as string[],
  minEvidence: 0,
  onMissing: 'state' as const,
  ...over,
});

function textOf(doc: Record<string, unknown>): string {
  const out: string[] = [];
  const walk = (n: unknown): void => {
    if (Array.isArray(n)) {
      n.forEach(walk);
      return;
    }
    if (typeof n !== 'object' || n === null) return;
    const node = n as Record<string, unknown>;
    if (typeof node.text === 'string') out.push(node.text);
    walk(node.content);
  };
  walk(doc);
  return out.join(' | ');
}

describe('composeArtifact', () => {
  it('seals every fact against BOTH the text and the value', () => {
    // A citation composed here must read `traceable` on first render, with no
    // later step needed to make it so.
    const t = template([
      section({ key: 'impact', heading: 'Impact', requires: ['outcome'], minEvidence: 1 }),
    ]);
    const plan = planTemplate(t, { outcome: 1 });
    const result = composeArtifact(t, plan, { outcome: [outcome('a', 'People served', 412)] });
    expect(result.status).toBe('composed');
    if (result.status !== 'composed') return;

    const spans = readCitationSpans(result.doc);
    expect(spans).toHaveLength(1);
    expect(spans[0].intact).toBe(true);

    const record: EvidenceRecord = {
      status: 'resolved',
      ref: 'outcome:a',
      kind: 'outcome',
      id: 'a',
      label: 'People served',
      value: 412,
      unit: 'people',
      labelSuppressed: false,
    };
    expect(assessCitation({ ...spans[0], v: spans[0].v }, spans[0].text, record).verdict).toBe(
      'traceable',
    );
  });

  it('goes evidence-changed if the row moves under the composed sentence', () => {
    const t = template([
      section({ key: 'impact', heading: 'Impact', requires: ['outcome'], minEvidence: 1 }),
    ]);
    const plan = planTemplate(t, { outcome: 1 });
    const result = composeArtifact(t, plan, { outcome: [outcome('a', 'People served', 412)] });
    if (result.status !== 'composed') throw new Error('expected composed');
    const span = readCitationSpans(result.doc)[0];
    const moved: EvidenceRecord = {
      status: 'resolved',
      ref: 'outcome:a',
      kind: 'outcome',
      id: 'a',
      label: 'People served',
      value: 407,
      unit: 'people',
      labelSuppressed: false,
    };
    expect(assessCitation({ ...span, v: span.v }, span.text, moved).verdict).toBe(
      'evidence-changed',
    );
  });

  it('STATES absence, and never cites it', () => {
    // The absence line is a statement about the workspace, not a claim about
    // the nonprofit, so attaching evidence to it would be a category error.
    const t = template([
      section({ key: 'impact', heading: 'Impact', requires: ['outcome'], minEvidence: 1 }),
    ]);
    const plan = planTemplate(t, { outcome: 0 });
    const result = composeArtifact(t, plan, {});
    if (result.status !== 'composed') throw new Error('expected composed');
    expect(textOf(result.doc)).toMatch(/No outcome data has been recorded/);
    expect(readCitationSpans(result.doc)).toEqual([]);
  });

  it('omits a section the template asked to omit', () => {
    const t = template([
      section({ key: 'a', heading: 'Kept', requires: [] }),
      section({
        key: 'b',
        heading: 'Dropped',
        requires: ['program'],
        minEvidence: 1,
        onMissing: 'omit',
      }),
    ]);
    const result = composeArtifact(t, planTemplate(t, { program: 0 }), {});
    if (result.status !== 'composed') throw new Error('expected composed');
    const body = textOf(result.doc);
    expect(body).toMatch(/Kept/);
    expect(body).not.toMatch(/Dropped/);
  });

  it('refuses the whole document when a block section has nothing', () => {
    const t = template([
      section({
        key: 'i',
        heading: 'Impact',
        requires: ['outcome'],
        minEvidence: 1,
        onMissing: 'block',
      }),
    ]);
    const result = composeArtifact(t, planTemplate(t, { outcome: 0 }), {});
    expect(result.status).toBe('blocked');
    if (result.status !== 'blocked') return;
    expect(result.reason).toMatch(/needs outcome data/);
  });

  it('leaves an empty paragraph for Phil rather than writing prose itself', () => {
    // The composer lays down structure and facts. Prose is Phil's, and the slot
    // is what it writes into.
    const t = template([section({ key: 's', heading: 'Summary', requires: [] })]);
    const result = composeArtifact(t, planTemplate(t, {}), {});
    if (result.status !== 'composed') throw new Error('expected composed');
    const paras = JSON.stringify(result.doc).match(/"type":"paragraph","content":\[\]/g) ?? [];
    expect(paras.length).toBeGreaterThan(0);
  });

  it('reports every cited ref, deduped, so the caller can resolve them', () => {
    const t = template([
      section({ key: 'i', heading: 'Impact', requires: ['outcome'], minEvidence: 1 }),
    ]);
    const plan = planTemplate(t, { outcome: 2 });
    const result = composeArtifact(t, plan, {
      outcome: [
        outcome('a', 'Served', 412),
        outcome('a', 'Served', 412),
        outcome('b', 'Meals', 90),
      ],
    });
    if (result.status !== 'composed') throw new Error('expected composed');
    expect(result.citedRefs.sort()).toEqual(['outcome:a', 'outcome:b']);
  });

  it('a fully composed document reports 100 percent intact', () => {
    const t = template([
      section({ key: 's', heading: 'Summary', requires: [] }),
      section({ key: 'i', heading: 'Impact', requires: ['outcome'], minEvidence: 1 }),
    ]);
    const plan = planTemplate(t, { outcome: 2 });
    const result = composeArtifact(t, plan, {
      outcome: [outcome('a', 'Served', 412), outcome('b', 'Meals', 90)],
    });
    if (result.status !== 'composed') throw new Error('expected composed');
    expect(citationIntegrity(result.doc)).toMatchObject({ total: 2, intact: 2, stale: 0 });
  });

  it('groups every fact in a section into ONE flowing paragraph, not one per fact', () => {
    // The original shape put each cited sentence in its own paragraph, which
    // read like an export rather than something a person wrote. Multiple facts
    // in the same section now land as siblings inside a single paragraph node,
    // separated by plain space, with no invented connective language.
    const t = template([
      section({ key: 'i', heading: 'Impact', requires: ['outcome'], minEvidence: 1 }),
    ]);
    const plan = planTemplate(t, { outcome: 3 });
    const result = composeArtifact(t, plan, {
      outcome: [
        outcome('a', 'Served', 412),
        outcome('b', 'Meals', 90),
        outcome('c', 'Referrals', 12),
      ],
    });
    if (result.status !== 'composed') throw new Error('expected composed');

    const paragraphs = (result.doc.content as Record<string, unknown>[]).filter(
      (n) => n.type === 'paragraph',
    );
    // One paragraph carrying all three facts, plus the trailing empty prose slot.
    expect(paragraphs).toHaveLength(2);
    const factParagraph = paragraphs[0].content as Record<string, unknown>[];
    // Three cited sentences and two plain, uncited separators between them.
    expect(factParagraph).toHaveLength(5);
    expect(factParagraph.filter((n) => Array.isArray(n.marks) && n.marks.length > 0)).toHaveLength(
      3,
    );

    // Every fact is still independently sealed: grouping them changed the
    // document's shape, never what a citation covers or verifies against.
    const spans = readCitationSpans(result.doc);
    expect(spans).toHaveLength(3);
    expect(spans.every((s) => s.intact)).toBe(true);
    expect(spans.map((s) => s.ref).sort()).toEqual(['outcome:a', 'outcome:b', 'outcome:c']);
  });

  it('a single fact still composes as a lone paragraph, unchanged', () => {
    const t = template([
      section({ key: 'i', heading: 'Impact', requires: ['outcome'], minEvidence: 1 }),
    ]);
    const plan = planTemplate(t, { outcome: 1 });
    const result = composeArtifact(t, plan, { outcome: [outcome('a', 'Served', 412)] });
    if (result.status !== 'composed') throw new Error('expected composed');
    const factParagraph = (result.doc.content as Record<string, unknown>[]).find(
      (n) => n.type === 'paragraph',
    );
    expect((factParagraph!.content as unknown[]).length).toBe(1);
  });

  it('does not invent a figure when the value is null', () => {
    const t = template([
      section({ key: 'i', heading: 'Impact', requires: ['outcome'], minEvidence: 1 }),
    ]);
    const plan = planTemplate(t, { outcome: 1 });
    const result = composeArtifact(t, plan, {
      outcome: [{ ref: 'outcome:z', kind: 'outcome', label: 'Served', value: null, unit: null }],
    });
    if (result.status !== 'composed') throw new Error('expected composed');
    expect(textOf(result.doc)).toMatch(/Served: not recorded\./);
    // And the seal still holds: hashEvidenceValue(null) is a real, comparable value.
    expect(readCitationSpans(result.doc)[0].v).toBe(hashEvidenceValue(null));
  });
});
