/**
 * The plugin driven by resolved evidence, through a real editor.
 *
 * These are the tests that prove the trust view stopped being decoration: a
 * citation only reads `traceable` once evidence has actually been resolved and
 * matched, and every other path lands on a state that says so.
 */
import { Editor } from '@tiptap/core';
import Document from '@tiptap/extension-document';
import Paragraph from '@tiptap/extension-paragraph';
import Text from '@tiptap/extension-text';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { EvidenceRecord } from '@api';
import { CitationMark } from '../citations/CitationMark';
import { CitationTrust } from '../citations/CitationTrust';
import {
  citationTrustState,
  setResolvedEvidence,
  TRUST_CLASS,
} from '../citations/citationTrustPlugin';
import { hashEvidenceValue } from './evidenceVerdict';

const REF = 'outcome:9f2a1c44-0d2b-4f8e-9a11-2b3c4d5e6f70';
const SENTENCE = 'we served 412 people';

function resolved(value: unknown): EvidenceRecord {
  return {
    status: 'resolved',
    ref: REF,
    kind: 'outcome',
    id: '9f2a1c44-0d2b-4f8e-9a11-2b3c4d5e6f70',
    label: 'People served',
    value,
    unit: 'people',
    labelSuppressed: false,
  };
}

let editor: Editor;

beforeEach(() => {
  editor = new Editor({
    extensions: [Document, Paragraph, Text, CitationMark, CitationTrust],
    content: `<p>${SENTENCE}</p>`,
  });
  editor.commands.setTextSelection({ from: 1, to: 1 + SENTENCE.length });
});

// Every editor this file builds is destroyed after its test. Tiptap wraps a
// ProseMirror EditorView, and an EditorView keeps a DOMObserver whose flush is
// scheduled on a timer. Leave the view alive and that timer outlives the test
// file: jsdom tears `document` down, the orphaned flush fires, and vitest
// records `ReferenceError: document is not defined` as an UNHANDLED error.
//
// That failure is worth describing precisely, because it lies twice. It is
// reported against whichever file happened to be running when the timer fired,
// not the one that leaked the view, and it fails the run while every assertion
// passes: `8661 passed, 0 failed, 1 error`. It fired on roughly one full-suite
// run in three, which made it look like infrastructure rather than a bug, and
// on 2026-08-22 it blocked a production land.

afterEach(() => {
  editor?.destroy();
});

/** Push evidence into the plugin the way `useArtifactEvidence` does. */
function push(records: Map<string, EvidenceRecord>): void {
  editor.view.dispatch(setResolvedEvidence(editor.state.tr, records));
}

function verdicts(): string[] {
  return (citationTrustState(editor.state)?.assessments ?? []).map((a) => a.verdict);
}

describe('before anything resolves', () => {
  it('reports unresolved, NOT traceable', () => {
    // The critical default. A citation must not read as backed while a fetch is
    // still in flight, or the trust view lies for the first second of every load.
    editor.commands.setCitation({ ref: REF, valueHash: hashEvidenceValue(412) });
    expect(verdicts()).toEqual(['unresolved']);
  });
});

describe('once evidence resolves', () => {
  it('traceable when the text and the value both still match', () => {
    editor.commands.setCitation({ ref: REF, valueHash: hashEvidenceValue(412) });
    push(new Map([[REF, resolved(412)]]));
    expect(verdicts()).toEqual(['traceable']);
  });

  it('evidence-changed when the row moved under unchanged text', () => {
    // The hole the resolver closes: nothing in the document changed.
    editor.commands.setCitation({ ref: REF, valueHash: hashEvidenceValue(412) });
    push(new Map([[REF, resolved(407)]]));
    expect(verdicts()).toEqual(['evidence-changed']);
  });

  it('edited when a person changed the covered text', () => {
    editor.commands.setCitation({ ref: REF, valueHash: hashEvidenceValue(412) });
    push(new Map([[REF, resolved(412)]]));
    editor.commands.setTextSelection({ from: 11, to: 14 });
    editor.commands.insertContent('500');
    expect(verdicts()).toEqual(['edited']);
  });

  it('unresolved when the row is gone from the workspace', () => {
    editor.commands.setCitation({ ref: REF, valueHash: hashEvidenceValue(412) });
    push(new Map([[REF, { status: 'unresolved', ref: REF, reason: 'not-found' }]]));
    expect(verdicts()).toEqual(['unresolved']);
  });

  it('unsealed when the citation carries no value hash', () => {
    editor.commands.setCitation({ ref: REF });
    push(new Map([[REF, resolved(412)]]));
    expect(verdicts()).toEqual(['unsealed']);
  });
});

describe('decorations follow the verdict', () => {
  it('uses the verdict class and exposes it as a data attribute', () => {
    editor.commands.setCitation({ ref: REF, valueHash: hashEvidenceValue(412) });
    push(new Map([[REF, resolved(407)]]));
    const decorations = citationTrustState(editor.state)?.decorations.find() ?? [];
    expect(decorations).toHaveLength(1);
    const spec = (decorations[0] as unknown as { type: { attrs: Record<string, string> } }).type
      .attrs;
    expect(spec.class).toBe(TRUST_CLASS['evidence-changed']);
    expect(spec['data-citation-verdict']).toBe('evidence-changed');
  });

  it('gives unsealed its own class, never the traceable one', () => {
    editor.commands.setCitation({ ref: REF });
    push(new Map([[REF, resolved(412)]]));
    const decorations = citationTrustState(editor.state)?.decorations.find() ?? [];
    const spec = (decorations[0] as unknown as { type: { attrs: Record<string, string> } }).type
      .attrs;
    expect(spec.class).toBe(TRUST_CLASS.unsealed);
    expect(spec.class).not.toBe(TRUST_CLASS.traceable);
  });
});

describe('resealCitation is governed', () => {
  const attribution = { userId: 'user-1' };

  it('REFUSES on evidence-changed, even with valid attribution', () => {
    editor.commands.setCitation({ ref: REF, valueHash: hashEvidenceValue(412) });
    push(new Map([[REF, resolved(407)]]));
    const ok = editor.commands.resealCitation({
      verdict: 'evidence-changed',
      valueHash: hashEvidenceValue(407),
      attribution,
    });
    expect(ok).toBe(false);
    // And crucially the document is unchanged: still reporting the problem.
    expect(verdicts()).toEqual(['evidence-changed']);
  });

  it('REFUSES without attribution, so a re-seal is never anonymous', () => {
    editor.commands.setCitation({ ref: REF, valueHash: hashEvidenceValue(412) });
    push(new Map([[REF, resolved(412)]]));
    editor.commands.setTextSelection({ from: 11, to: 14 });
    editor.commands.insertContent('500');
    editor.commands.setTextSelection({ from: 1, to: 1 + 'we served 500 people'.length });

    expect(
      editor.commands.resealCitation({
        verdict: 'edited',
        valueHash: hashEvidenceValue(412),
        attribution: { userId: '  ' },
      }),
    ).toBe(false);
    expect(verdicts()).toEqual(['edited']);
  });

  it('ALLOWS an attributed re-seal of an edited citation, and clears it', () => {
    editor.commands.setCitation({ ref: REF, valueHash: hashEvidenceValue(412) });
    push(new Map([[REF, resolved(412)]]));
    editor.commands.setTextSelection({ from: 11, to: 14 });
    editor.commands.insertContent('500');
    expect(verdicts()).toEqual(['edited']);

    const edited = 'we served 500 people';
    editor.commands.setTextSelection({ from: 1, to: 1 + edited.length });
    expect(
      editor.commands.resealCitation({
        verdict: 'edited',
        valueHash: hashEvidenceValue(412),
        attribution,
      }),
    ).toBe(true);
    expect(verdicts()).toEqual(['traceable']);
  });

  it('never re-points a citation: the ref comes from the mark, not the caller', () => {
    editor.commands.setCitation({ ref: REF, valueHash: hashEvidenceValue(412) });
    push(new Map([[REF, resolved(412)]]));
    editor.commands.setTextSelection({ from: 11, to: 14 });
    editor.commands.insertContent('500');
    const edited = 'we served 500 people';
    editor.commands.setTextSelection({ from: 1, to: 1 + edited.length });
    editor.commands.resealCitation({
      verdict: 'edited',
      valueHash: hashEvidenceValue(412),
      attribution,
    });
    expect(citationTrustState(editor.state)?.ranges[0].ref).toBe(REF);
  });
});
