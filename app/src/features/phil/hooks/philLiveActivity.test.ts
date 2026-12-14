import { describe, expect, it } from 'vitest';
import type { PhilNdjsonProgressFrame } from '../../../api/domains/intelligence/philNdjsonFrames';
import {
  EMPTY_PHIL_LIVE_ACTIVITY,
  PHIL_ACTIVITY_TRAIL_CAP,
  isPhilActivityTerminal,
  isPhilLiveActivityEntry,
  reducePhilLiveActivityFrame,
  type PhilLiveActivity,
} from './philLiveActivity';

const phase = (
  seq: number,
  phase: string,
  label: string,
  surface?: string,
): PhilNdjsonProgressFrame => ({
  type: 'phase_v1',
  correlationId: 'c-1',
  payload: { seq, phase, label, ...(surface ? { surface } : {}) },
});

const gate = (
  seq: number,
  status: string,
  summary: string,
  reasons: unknown[] = [],
): PhilNdjsonProgressFrame => ({
  type: 'eval_v1',
  correlationId: 'c-1',
  payload: { seq, action: 'grant_draft', status, summary, reasons },
});

const fold = (frames: PhilNdjsonProgressFrame[], start = EMPTY_PHIL_LIVE_ACTIVITY) =>
  frames.reduce<PhilLiveActivity>(reducePhilLiveActivityFrame, start);

describe('reducePhilLiveActivityFrame', () => {
  it('walks the real lifecycle: routing, reading a named surface, writing, complete', () => {
    const state = fold([
      phase(1, 'routing', 'Working out what you need'),
      phase(2, 'reading', 'Reading your Donors', 'Donors'),
      phase(3, 'writing', 'Writing'),
      phase(4, 'complete', 'Done'),
    ]);
    expect(state.phase).toBe('complete');
    expect(state.label).toBe('Done');
    expect(state.surface).toBeUndefined();
    expect(state.lastSeq).toBe(4);
    expect(state.entries.map((e) => (e.kind === 'phase' ? e.phase : e.kind))).toEqual([
      'routing',
      'reading',
      'writing',
      'complete',
    ]);
    expect(isPhilActivityTerminal(state)).toBe(true);
  });

  it('shows the surface only while reading, and clears it on the next phase', () => {
    const reading = fold([phase(1, 'reading', 'Reading your Finance', 'Finance')]);
    expect(reading.surface).toBe('Finance');
    const writing = reducePhilLiveActivityFrame(reading, phase(2, 'writing', 'Writing'));
    expect(writing.surface).toBeUndefined();
    expect(writing.entries[0]).toMatchObject({ kind: 'phase', surface: 'Finance' });
  });

  it('drops a stale, duplicate, or out-of-order frame and keeps the same reference', () => {
    const state = fold([
      phase(1, 'routing', 'Working out what you need'),
      phase(3, 'writing', 'Writing'),
    ]);
    expect(reducePhilLiveActivityFrame(state, phase(3, 'writing', 'Writing'))).toBe(state);
    expect(reducePhilLiveActivityFrame(state, phase(2, 'reading', 'Late read', 'Grants'))).toBe(
      state,
    );
    expect(reducePhilLiveActivityFrame(state, gate(1, 'checking', 'Checking'))).toBe(state);
    expect(state.phase).toBe('writing');
  });

  it('folds gate events into the latest gate state and the timeline, on the shared seq', () => {
    const state = fold([
      phase(1, 'routing', 'Working out what you need'),
      phase(2, 'checking', 'Checking the grant draft'),
      gate(3, 'checking', 'Checking the draft against your records'),
      gate(4, 'ready_for_review', 'Checked against your records and ready for your review.'),
    ]);
    expect(state.gate).toEqual({
      seq: 4,
      action: 'grant_draft',
      status: 'ready_for_review',
      summary: 'Checked against your records and ready for your review.',
      reasons: [],
    });
    expect(state.phase).toBe('checking');
    expect(state.entries.filter((e) => e.kind === 'gate')).toHaveLength(2);
  });

  it('keeps only string reason codes from a gate frame', () => {
    const state = fold([
      gate(1, 'held_back', 'Held back for your review', ['unsupported_claim', 7]),
    ]);
    expect(state.gate?.reasons).toEqual(['unsupported_claim']);
  });

  it('ignores tool and plan frames, and malformed activity frames, without changing state', () => {
    const state = fold([phase(1, 'routing', 'Working out what you need')]);
    const tool: PhilNdjsonProgressFrame = {
      type: 'tool_start',
      payload: { toolInvocationId: 't1', toolName: 'list_open_grants' },
    };
    expect(reducePhilLiveActivityFrame(state, tool)).toBe(state);
    const malformed: PhilNdjsonProgressFrame = {
      type: 'phase_v1',
      payload: { seq: 2, phase: 'dreaming', label: 'Dreaming' },
    };
    expect(reducePhilLiveActivityFrame(state, malformed)).toBe(state);
    const noSeq: PhilNdjsonProgressFrame = {
      type: 'eval_v1',
      payload: { action: 'grant_draft', status: 'checking', summary: 'x', reasons: [] },
    };
    expect(reducePhilLiveActivityFrame(state, noSeq)).toBe(state);
  });

  it('caps the retained timeline at the trail cap, keeping the newest entries', () => {
    const frames: PhilNdjsonProgressFrame[] = [];
    for (let seq = 1; seq <= PHIL_ACTIVITY_TRAIL_CAP + 5; seq += 1) {
      frames.push(phase(seq, 'reading', `Read ${seq}`, 'Grants'));
    }
    const state = fold(frames);
    expect(state.entries).toHaveLength(PHIL_ACTIVITY_TRAIL_CAP);
    expect(state.entries[state.entries.length - 1]).toMatchObject({
      seq: PHIL_ACTIVITY_TRAIL_CAP + 5,
    });
    expect(state.lastSeq).toBe(PHIL_ACTIVITY_TRAIL_CAP + 5);
  });

  it('is terminal only after awaiting_review, blocked, or complete', () => {
    expect(isPhilActivityTerminal(undefined)).toBe(false);
    expect(isPhilActivityTerminal(fold([phase(1, 'writing', 'Writing')]))).toBe(false);
    expect(isPhilActivityTerminal(fold([phase(1, 'blocked', 'Held back')]))).toBe(true);
    expect(isPhilActivityTerminal(fold([phase(1, 'awaiting_review', 'Ready for review')]))).toBe(
      true,
    );
  });
});

describe('isPhilLiveActivityEntry', () => {
  it('accepts the two entry shapes after a persistence round-trip and rejects the rest', () => {
    const state = fold([
      phase(1, 'reading', 'Reading your Donors', 'Donors'),
      gate(2, 'ready_for_review', 'Ready for your review'),
    ]);
    const roundTripped: unknown[] = JSON.parse(JSON.stringify(state.entries)) as unknown[];
    expect(roundTripped.every(isPhilLiveActivityEntry)).toBe(true);
    expect(isPhilLiveActivityEntry({ kind: 'phase', label: 'no seq' })).toBe(false);
    expect(isPhilLiveActivityEntry({ kind: 'gate', seq: 1, action: 'x' })).toBe(false);
    expect(isPhilLiveActivityEntry('phase')).toBe(false);
    expect(isPhilLiveActivityEntry(null)).toBe(false);
  });
});
