import { describe, expect, it } from 'vitest';
import {
  jaccardSimilarity,
  mergeAppendOnlyBeats,
  resolveSendToUserBeats,
} from './resolveSendToUserBeats';

const beats = [
  { index: 0, kind: 'conversational', text: 'On it.', expects: 'none', workItemId: null },
  { index: 1, kind: 'finding', text: 'Found two grants.', citations: [{ id: 'c1' }], blocks: [] },
];

describe('resolveSendToUserBeats', () => {
  it('maps envelope.sendToUser.beats in order', () => {
    const out = resolveSendToUserBeats({ envelope: {} }, { sendToUser: { beats } });
    expect(out?.map((b) => b.text)).toEqual(['On it.', 'Found two grants.']);
    expect(out?.[1]?.kind).toBe('finding');
  });

  it('reads message.sendToUser and run.sendToUser', () => {
    expect(resolveSendToUserBeats({ message: { sendToUser: { beats } } })).toHaveLength(2);
    expect(resolveSendToUserBeats({ run: { sendToUser: { beats } } })).toHaveLength(2);
  });

  it('returns undefined for one beat, empty text, or missing data', () => {
    expect(resolveSendToUserBeats({ sendToUser: { beats: [beats[0]] } })).toBeUndefined();
    expect(
      resolveSendToUserBeats({ sendToUser: { beats: [{ text: ' ' }, { text: 'x' }] } }),
    ).toBeUndefined();
    expect(resolveSendToUserBeats(null, 'x', {})).toBeUndefined();
  });
});

describe('mergeAppendOnlyBeats', () => {
  it('keeps already-shown streamed beats first and appends distinct finalized beats', () => {
    const out = mergeAppendOnlyBeats({
      streamedBeats: [{ index: 0, kind: 'conversational', text: 'Checking QuickBooks now.' }],
      finalizedBeats: [
        { index: 0, kind: 'conversational', text: 'Checking QuickBooks now.' },
        { index: 1, kind: 'finding', text: 'QuickBooks is connected.' },
      ],
      responseContent: 'QuickBooks is connected.',
    });
    expect(out?.map((b) => b.text)).toEqual([
      'Checking QuickBooks now.',
      'QuickBooks is connected.',
    ]);
  });

  it('appends responseContent after a single streamed beat when finalized beats are absent', () => {
    const out = mergeAppendOnlyBeats({
      streamedBeats: [{ index: 0, kind: 'conversational', text: 'Let me check your setup.' }],
      finalizedBeats: undefined,
      responseContent: 'You have three active integrations.',
    });
    expect(out?.map((b) => b.text)).toEqual([
      'Let me check your setup.',
      'You have three active integrations.',
    ]);
  });

  it('never drops an earlier streamed beat even if finalized beats omit it', () => {
    const out = mergeAppendOnlyBeats({
      streamedBeats: [{ index: 0, kind: 'conversational', text: 'On it.' }],
      finalizedBeats: [
        { index: 0, kind: 'finding', text: 'First finding.' },
        { index: 1, kind: 'finding', text: 'Second finding.' },
      ],
      responseContent: 'Second finding.',
    });
    expect(out?.map((b) => b.text)).toEqual(['On it.', 'First finding.', 'Second finding.']);
  });

  it('supersedes an unsplit 4-paragraph MealConnect streamed beat with its 4 split finalized beats instead of duplicating the reply', () => {
    const p1 =
      'MealConnect tracks your food rescue donations, store pickup weights, and partner receipts.';
    const p2Draft =
      'Since MealConnect is already connected to your organization, we have two paths: sync live or upload an export.';
    const p2Verified =
      'MealConnect is not connected yet, so we have two ways to bring those records into Mind Light:';
    const p3 =
      '1. Connect your MealConnect portal account so pickups and poundage sync automatically.';
    const p4 =
      '2. Upload a MealConnect CSV export here and I will stage the donation rows for your review.';

    const unsplitStreamed = [p1, p2Draft, p3, p4].join('\n\n');
    const finalizedSplit = [p1, p2Verified, p3, p4].map((text, index) => ({
      index,
      kind: index === 3 ? 'artifact_handoff' : index === 0 ? 'conversational' : 'finding',
      text,
      expects: index === 3 ? 'choice' : 'none',
    }));

    expect(
      jaccardSimilarity(unsplitStreamed, [p1, p2Verified, p3, p4].join('\n\n')),
    ).toBeGreaterThan(0.55);

    const out = mergeAppendOnlyBeats({
      streamedBeats: [{ index: 0, kind: 'conversational', text: unsplitStreamed }],
      finalizedBeats: finalizedSplit,
      responseContent: [p1, p2Verified, p3, p4].join('\n\n'),
    });

    expect(out?.map((b) => b.text)).toEqual([p1, p2Verified, p3, p4]);
    expect(out?.some((b) => b.text.includes('Since MealConnect is already connected'))).toBe(false);
  });

  it('replaces a single pre-verify streamed beat in place when responseContent stripped an unverified sentence and finalizedBeats is empty', () => {
    const preVerify = [
      'MealConnect tracks your food rescue donations, store pickup weights, and partner receipts.',
      'Since MealConnect is already connected to your organization, we have two paths:',
      '1. Connect your MealConnect portal account so pickups sync automatically.',
      '2. Upload a MealConnect CSV export here and I will stage the rows for review.',
    ].join('\n\n');
    const postVerify = [
      'MealConnect tracks your food rescue donations, store pickup weights, and partner receipts.',
      '1. Connect your MealConnect portal account so pickups sync automatically.',
      '2. Upload a MealConnect CSV export here and I will stage the rows for review.',
    ].join('\n\n');

    const singleOut = mergeAppendOnlyBeats({
      streamedBeats: [{ index: 0, kind: 'conversational', text: preVerify }],
      finalizedBeats: undefined,
      responseContent: postVerify,
    });
    expect(singleOut).toBeUndefined();

    const withPreambleOut = mergeAppendOnlyBeats({
      streamedBeats: [
        { index: 0, kind: 'conversational', text: 'Checking MealConnect now.' },
        { index: 1, kind: 'finding', text: preVerify },
      ],
      finalizedBeats: undefined,
      responseContent: postVerify,
    });
    expect(withPreambleOut?.map((b) => b.text)).toEqual(['Checking MealConnect now.', postVerify]);
  });
});
