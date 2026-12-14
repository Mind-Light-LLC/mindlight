import { describe, expect, it } from 'vitest';
import {
  citationKey,
  matchMarksToLibrary,
  matchMarkToLibraryItem,
  numberCitations,
  phaseLabel,
  progressLabel,
} from './philDraftSession';
import type { LibraryItem } from './philDraftSession';

const item = (id: string, label: string, text: string): LibraryItem => ({
  id,
  label,
  text,
  preview: text.slice(0, 80),
  sourceLabel: 'Test',
});

describe('progressLabel', () => {
  it('names a tool read in words, not in the runtime tool id', () => {
    expect(progressLabel({ type: 'tool_start', payload: { name: 'read_mission_ledger' } })).toBe(
      'Phil is reading: mission ledger',
    );
  });
  it('relays a step label and stays silent on tool_end', () => {
    expect(progressLabel({ type: 'step_v1', payload: { label: 'Checking every claim' } })).toBe(
      'Phil is checking every claim',
    );
    expect(progressLabel({ type: 'tool_end', payload: {} })).toBeNull();
  });
  it('has a line for a tool frame with no name, so the pill never goes blank', () => {
    expect(progressLabel({ type: 'tool_start', payload: {} })).toBe('Phil is reading your record');
  });
});

describe('phaseLabel', () => {
  it('counts sources with the right plural', () => {
    expect(phaseLabel('ready', [])).toBe('Draft ready, 0 sources cited');
    expect(phaseLabel('ready', [{ n: 1, label: 'a', snippet: '', raw: null }])).toBe(
      'Draft ready, 1 source cited',
    );
  });
  it('is empty at rest', () => {
    expect(phaseLabel('rest', [])).toBe('');
  });
});

describe('numberCitations', () => {
  it('assigns one number per distinct source, in arrival order', () => {
    const marks = numberCitations([
      { label: 'Mission', snippet: 'x', raw: { kind: 'ledger', rowId: 'r1' } },
      { label: 'Program A', snippet: 'y', raw: { kind: 'program', programId: 'p1' } },
      { label: 'Mission', snippet: 'z', raw: { kind: 'ledger', rowId: 'r1' } },
    ]);
    expect(marks.map((m) => [m.n, m.label])).toEqual([
      [1, 'Mission'],
      [2, 'Program A'],
    ]);
  });
  it('falls back to label plus snippet when no typed citation is present', () => {
    expect(citationKey({ label: 'Past answer', snippet: 'We served 312 youth' })).toBe(
      'label:past answer|we served 312 youth',
    );
  });
});

describe('matchMarkToLibraryItem', () => {
  const items = [
    item('program-p1', 'After-School Hubs', 'Three school-site hubs on the east side.'),
    item(
      'mission-statement-np',
      'Mission statement',
      'We give every middle-school student a place to go.',
    ),
  ];
  it('matches a program citation to its row by id, ignoring the label', () => {
    const hit = matchMarkToLibraryItem(
      { n: 1, label: 'Program', snippet: '', raw: { kind: 'program', programId: 'p1' } },
      items,
    );
    expect(hit?.id).toBe('program-p1');
  });
  it('matches by label when no typed id is available', () => {
    const hit = matchMarkToLibraryItem(
      { n: 1, label: 'mission statement', snippet: '', raw: null },
      items,
    );
    expect(hit?.id).toBe('mission-statement-np');
  });
  it('matches a long snippet against the item text, and refuses a short one', () => {
    const long = 'We give every middle-school student a place to go after the bell rings';
    expect(
      matchMarkToLibraryItem({ n: 1, label: 'Ledger', snippet: long, raw: null }, items)?.id,
    ).toBe('mission-statement-np');
    expect(
      matchMarkToLibraryItem({ n: 1, label: 'Ledger', snippet: 'We give', raw: null }, items),
    ).toBeNull();
  });
});

describe('matchMarksToLibrary', () => {
  it('lights matched rows by number and keeps the unmatched so nothing cited is hidden', () => {
    const items = [item('program-p1', 'Hubs', 'Hubs text')];
    const { byItemId, unmatched } = matchMarksToLibrary(
      [
        { n: 1, label: 'IRS Publication 1771', snippet: 'sector guidance', raw: null },
        { n: 2, label: 'Hubs', snippet: '', raw: { kind: 'program', programId: 'p1' } },
      ],
      items,
    );
    expect(byItemId.get('program-p1')).toBe(2);
    expect(unmatched.map((m) => m.n)).toEqual([1]);
  });
});
