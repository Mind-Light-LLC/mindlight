/**
 * Behaviour of the mark, the range walker, and the trust plugin, driven through
 * a real TipTap editor rather than a hand-built document, so the assertions are
 * about what ProseMirror actually does.
 */
import { Editor } from '@tiptap/core';
import Document from '@tiptap/extension-document';
import Paragraph from '@tiptap/extension-paragraph';
import Text from '@tiptap/extension-text';
import Bold from '@tiptap/extension-bold';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CitationMark } from './CitationMark';
import { CitationTrust } from './CitationTrust';
import { readCitationRanges } from './citationRanges';
import { citationTrustState } from './citationTrustPlugin';
import { hashCitedText, readCitationSpans } from './citationMarks';

function makeEditor(content?: string): Editor {
  return new Editor({
    extensions: [Document, Paragraph, Text, Bold, CitationMark, CitationTrust],
    content: content ?? '<p>we served 412 people this year</p>',
  });
}

let editor: Editor;
beforeEach(() => {
  editor = makeEditor();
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

/** Select `text` inside the document and return its range. */
function selectText(ed: Editor, text: string): { from: number; to: number } {
  const full = ed.state.doc.textBetween(0, ed.state.doc.content.size, ' ');
  const index = full.indexOf(text);
  if (index === -1) throw new Error(`"${text}" not in document`);
  // +1 for the opening paragraph token.
  const from = index + 1;
  const to = from + text.length;
  ed.commands.setTextSelection({ from, to });
  return { from, to };
}

describe('setCitation', () => {
  it('seals the selected text with its hash', () => {
    selectText(editor, 'we served 412 people');
    editor.commands.setCitation({ ref: 'outcome:abc' });
    const ranges = readCitationRanges(editor.state.doc);
    expect(ranges).toHaveLength(1);
    expect(ranges[0].ref).toBe('outcome:abc');
    expect(ranges[0].h).toBe(hashCitedText('we served 412 people'));
    expect(ranges[0].intact).toBe(true);
  });

  it('refuses a collapsed selection, which would seal the empty string', () => {
    editor.commands.setTextSelection(2);
    expect(editor.commands.setCitation({ ref: 'outcome:abc' })).toBe(false);
    expect(readCitationRanges(editor.state.doc)).toEqual([]);
  });

  it('refuses without a ref', () => {
    selectText(editor, 'we served');
    expect(editor.commands.setCitation({ ref: '' })).toBe(false);
  });
});

describe('inclusive: false', () => {
  it('does NOT extend the citation when typing at its end', () => {
    // The property the whole trust model rests on. If the mark were inclusive,
    // this new text would silently become "cited" by evidence never checked
    // against it.
    const { to } = selectText(editor, 'we served 412 people');
    editor.commands.setCitation({ ref: 'outcome:abc' });
    editor.commands.setTextSelection(to);
    editor.commands.insertContent(' and 90 families');

    const ranges = readCitationRanges(editor.state.doc);
    expect(ranges).toHaveLength(1);
    expect(ranges[0].text).toBe('we served 412 people');
    expect(ranges[0].intact).toBe(true);
  });

  it('does NOT extend when typing at its start', () => {
    const { from } = selectText(editor, 'we served 412 people');
    editor.commands.setCitation({ ref: 'outcome:abc' });
    editor.commands.setTextSelection(from);
    editor.commands.insertContent('Last year ');

    const ranges = readCitationRanges(editor.state.doc);
    expect(ranges[0].text).toBe('we served 412 people');
    expect(ranges[0].intact).toBe(true);
  });
});

describe('editing inside a cited range', () => {
  it('breaks the seal', () => {
    const { from, to } = selectText(editor, 'we served 412 people');
    editor.commands.setCitation({ ref: 'outcome:abc' });
    // Replace 412 with 500, inside the sealed range.
    const numberAt = editor.state.doc.textBetween(from, to, ' ').indexOf('412') + from;
    editor.commands.setTextSelection({ from: numberAt, to: numberAt + 3 });
    editor.commands.insertContent('500');

    const ranges = readCitationRanges(editor.state.doc);
    expect(ranges).toHaveLength(1);
    expect(ranges[0].text).toContain('500');
    expect(ranges[0].intact).toBe(false);
  });
});

describe('adjacency', () => {
  it('joins a cited run split by another mark', () => {
    // Bolding one word inside a cited sentence splits it into three text nodes.
    // Without joining, each fragment would hash separately and all three would
    // report stale on a sentence nobody edited.
    selectText(editor, 'we served 412 people');
    editor.commands.setCitation({ ref: 'outcome:abc' });
    selectText(editor, '412');
    editor.commands.setBold();

    const ranges = readCitationRanges(editor.state.doc);
    expect(ranges).toHaveLength(1);
    expect(ranges[0].text).toBe('we served 412 people');
    expect(ranges[0].intact).toBe(true);
  });

  it('keeps two different citations separate', () => {
    selectText(editor, 'we served');
    editor.commands.setCitation({ ref: 'outcome:a' });
    selectText(editor, '412 people');
    editor.commands.setCitation({ ref: 'outcome:b' });
    expect(readCitationRanges(editor.state.doc).map((r) => r.ref)).toEqual([
      'outcome:a',
      'outcome:b',
    ]);
  });
});

describe('the two walkers agree', () => {
  it('gives the same refs and verdicts as the JSON walker', () => {
    // citationRanges walks a live PM doc for positions; citationMarks walks
    // stored JSON. Two walkers is two chances to disagree, so this pins them
    // together: an edit to either adjacency rule fails here rather than drifting.
    selectText(editor, 'we served 412 people');
    editor.commands.setCitation({ ref: 'outcome:abc' });
    selectText(editor, '412');
    editor.commands.setBold();

    const fromDoc = readCitationRanges(editor.state.doc);
    const fromJson = readCitationSpans(editor.getJSON());

    expect(fromJson.map((s) => [s.ref, s.text, s.intact])).toEqual(
      fromDoc.map((r) => [r.ref, r.text, r.intact]),
    );
  });

  it('agrees when a citation has gone stale', () => {
    const { from, to } = selectText(editor, 'we served 412 people');
    editor.commands.setCitation({ ref: 'outcome:abc' });
    const numberAt = editor.state.doc.textBetween(from, to, ' ').indexOf('412') + from;
    editor.commands.setTextSelection({ from: numberAt, to: numberAt + 3 });
    editor.commands.insertContent('500');

    const fromDoc = readCitationRanges(editor.state.doc);
    const fromJson = readCitationSpans(editor.getJSON());
    expect(fromJson.map((s) => s.intact)).toEqual(fromDoc.map((r) => r.intact));
    expect(fromDoc[0].intact).toBe(false);
  });
});

describe('the trust plugin', () => {
  it('decorates each citation once', () => {
    selectText(editor, 'we served 412 people');
    editor.commands.setCitation({ ref: 'outcome:abc' });
    const state = citationTrustState(editor.state);
    expect(state?.enabled).toBe(true);
    expect(state?.ranges).toHaveLength(1);
    expect(state?.decorations.find()).toHaveLength(1);
  });

  it('drops decorations when switched off and restores them when back on', () => {
    selectText(editor, 'we served 412 people');
    editor.commands.setCitation({ ref: 'outcome:abc' });

    editor.commands.setCitationTrust(false);
    expect(citationTrustState(editor.state)?.decorations.find()).toHaveLength(0);
    // Ranges are still computed while hidden, so a summary can be shown with the
    // highlighting off.
    expect(citationTrustState(editor.state)?.ranges).toHaveLength(1);

    editor.commands.toggleCitationTrust();
    expect(citationTrustState(editor.state)?.enabled).toBe(true);
    expect(citationTrustState(editor.state)?.decorations.find()).toHaveLength(1);
  });

  it('does not recompute on a selection-only transaction', () => {
    selectText(editor, 'we served 412 people');
    editor.commands.setCitation({ ref: 'outcome:abc' });
    const before = citationTrustState(editor.state);
    editor.commands.setTextSelection(2);
    // Identity, not equality: the plugin must reuse the previous state object
    // rather than rebuild it, which is what makes caret movement free.
    expect(citationTrustState(editor.state)).toBe(before);
  });
});
