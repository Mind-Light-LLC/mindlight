import { describe, expect, it } from 'vitest';
import { workspaceAccent } from '@styles/palette';
import type { PhilV3CreationDraft } from '@/types/philV3Envelope';
import {
  MAX_DRAFT_FIELDS,
  buildLiveDraft,
  draftAccentForCapability,
  normalizeCreationDraft,
  questionWhy,
  recommendedOptionIndex,
} from './philAskFirstDraft';
import type { PhilAskFirstQuestion } from './philAskFirstHelpers';

const DRAFT: PhilV3CreationDraft = {
  capability: 'event-create',
  title: 'Donor Appreciation Brunch',
  fields: [
    { key: 'kind', label: 'Kind', state: 'empty' },
    { key: 'start', label: 'Start time', state: 'empty' },
    { key: 'budget', label: 'Budget', value: '$1,850', state: 'suggested', source: 'last year' },
  ],
};

const QUESTIONS: PhilAskFirstQuestion[] = [
  { header: 'Kind', question: 'What kind?', fieldKey: 'kind', options: [{ label: 'Brunch' }] },
  { header: 'Date', question: 'When?', options: [{ label: 'Feb 20' }] },
  {
    header: 'Start',
    question: 'What time?',
    fieldKey: 'start',
    options: [{ label: '10:00 AM' }, { label: '7:00 PM' }],
  },
];

describe('normalizeCreationDraft', () => {
  it('keeps a well-formed draft and drops malformed fields', () => {
    const draft = normalizeCreationDraft({
      capability: 'event-create',
      title: ' Brunch ',
      fields: [
        { key: 'kind', label: 'Kind', state: 'filled', value: 'Donor appreciation' },
        { key: 'x', label: 'Bad state', state: 'asking' },
        { label: 'No key', state: 'empty' },
        'not a field',
      ],
    });
    expect(draft).toEqual({
      capability: 'event-create',
      title: 'Brunch',
      fields: [{ key: 'kind', label: 'Kind', state: 'filled', value: 'Donor appreciation' }],
    });
  });

  it('returns null for anything that is not a draft', () => {
    for (const raw of [null, undefined, 'draft', [], { title: 'T', fields: [] }]) {
      expect(normalizeCreationDraft(raw)).toBeNull();
    }
    expect(
      normalizeCreationDraft({ capability: 'c', title: 'T', fields: [{ key: 'k', label: 'L' }] }),
    ).toBeNull();
  });

  it('caps how many fields the card lists', () => {
    const fields = Array.from({ length: MAX_DRAFT_FIELDS + 4 }, (_v, i) => ({
      key: `f${i}`,
      label: `Field ${i}`,
      state: 'empty',
    }));
    expect(normalizeCreationDraft({ capability: 'c', title: 'T', fields })?.fields).toHaveLength(
      MAX_DRAFT_FIELDS,
    );
  });
});

describe('ask-first v2 helpers', () => {
  it('reads a recommended index only when it names an option', () => {
    const base = { header: 'H', question: 'Q?', options: [{ label: 'A' }, { label: 'B' }] };
    expect(recommendedOptionIndex({ ...base, recommended: 1 })).toBe(1);
    expect(recommendedOptionIndex({ ...base, recommended: 2 })).toBeNull();
    expect(recommendedOptionIndex({ ...base, recommended: -1 })).toBeNull();
    expect(recommendedOptionIndex({ ...base, recommended: 0.5 })).toBeNull();
    expect(recommendedOptionIndex(base)).toBeNull();
  });

  it('lets a custom answer fill its field', () => {
    const live = buildLiveDraft(
      {
        capability: 'event-create',
        title: 'T',
        fields: [{ key: 'g', label: 'G', state: 'empty' }],
      },
      [{ header: 'G', question: 'Guests?', options: [], fieldKey: 'g' }],
      {},
      { 0: ' about 80 ' },
      0,
    );
    expect(live.fields[0]).toMatchObject({ state: 'filled', value: 'about 80' });
  });

  it('paints the draft in the workspace its capability lands in', () => {
    expect(draftAccentForCapability('event-create')).toBe(workspaceAccent.events);
    expect(draftAccentForCapability('grants.draft')).toBe(workspaceAccent.grants);
    expect(draftAccentForCapability('widget-create')).toBeNull();
  });
});

describe('buildLiveDraft', () => {
  it('marks the active question field as asking and keeps the rest as sent', () => {
    const live = buildLiveDraft(DRAFT, QUESTIONS, {}, {}, 2);
    expect(live.fields.map((f) => f.state)).toEqual(['empty', 'asking', 'suggested']);
    expect(live.fields[2]).toEqual({
      key: 'budget',
      label: 'Budget',
      value: '$1,850',
      state: 'suggested',
      source: 'last year',
    });
  });

  it('fills a field from picked and typed answers, joined in order', () => {
    const live = buildLiveDraft(
      DRAFT,
      QUESTIONS,
      { 0: ['Brunch'], 2: ['10:00 AM'] },
      { 2: 'or 11' },
      1,
    );
    expect(live.fields[0]).toMatchObject({ state: 'filled', value: 'Brunch', source: null });
    expect(live.fields[1]).toMatchObject({ state: 'filled', value: '10:00 AM, or 11' });
  });

  it('leaves a field with no linked question exactly as Phil sent it', () => {
    const live = buildLiveDraft(DRAFT, [], {}, {}, 0);
    expect(live.fields.map((f) => f.state)).toEqual(['empty', 'empty', 'suggested']);
    expect(live.title).toBe('Donor Appreciation Brunch');
    expect(live.capability).toBe('event-create');
  });
});

describe('questionWhy', () => {
  it('returns the trimmed why line, or null when blank or absent', () => {
    const base = { header: 'H', question: 'Q?', options: [] };
    expect(questionWhy({ ...base, why: '  Your last event started at 10.  ' })).toBe(
      'Your last event started at 10.',
    );
    expect(questionWhy({ ...base, why: '   ' })).toBeNull();
    expect(questionWhy(base)).toBeNull();
    expect(questionWhy(undefined)).toBeNull();
  });
});
