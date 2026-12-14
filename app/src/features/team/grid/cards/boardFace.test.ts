import { describe, expect, it } from 'vitest';
import { cardSize, type StencilView } from '@features/widgets';
import { readOf } from '../data/teamPageData';
import { TEAM_FIXTURE_NOW, teamPageFixture } from '../data/teamPageFixture';
import {
  BOARD_FACE_STAGES,
  BOARD_FAILED,
  OUTBOUND_UNKNOWN,
  boardFace,
  boardPipelineModel,
} from './boardFace';

const page = teamPageFixture();
const ready = (face: ReturnType<typeof boardFace>) => {
  if (face.state !== 'ready') throw new Error(`expected ready, got ${face.state}`);
  return face;
};

describe('boardFace', () => {
  it('names the stages in the canonical order for the Board face', () => {
    expect(BOARD_FACE_STAGES.map((stage) => stage.id)).toEqual([
      'open',
      'waiting',
      'in_progress',
      'done',
    ]);
  });

  it('counts every stage against the whole board and names the newest cards', () => {
    const face = ready(boardFace(page, 'large', TEAM_FIXTURE_NOW));
    expect(face.stages.map((stage) => [stage.label, stage.count.value, stage.count.of])).toEqual([
      ['Proposed by Phil', 2, 6],
      ['Waiting for approval', 3, 6],
      ['Doing', 0, 6],
      ['Done', 1, 6],
    ]);
    const waiting = face.stages[1];
    expect(waiting.cards.map((card) => [card.title, card.capability, card.onViewer])).toEqual([
      ['Tax receipt and thank-you', 'Send donor outreach', true],
      ['Reimburse the venue deposit', 'Approve an expense', false],
    ]);
    // The message waiting to send stands in the count and is not a named card.
    expect(waiting.hiddenCount).toBe(1);
    expect(face.stages[0].cards[0]).toMatchObject({ kind: 'task', personName: 'Dana Kim' });
    expect(face.note).toBeNull();
  });

  it('says how many wait on the viewer, of everything waiting, as the Board does', () => {
    const face = ready(boardFace(page, 'large', TEAM_FIXTURE_NOW));
    expect(face.waitingOnViewer).toEqual({ value: 2, of: 3, unit: 'wait on you' });
    // Once the window passes, any approver may decide the card named to someone else.
    const late = ready(boardFace(page, 'large', new Date('2026-11-19T00:00:00Z')));
    expect(late.waitingOnViewer.value).toBe(3);
    // Below the approver floor nothing on the board is the viewer's to decide.
    const leo = ready(
      boardFace({ ...page, userId: 'profile-team-leo' }, 'large', TEAM_FIXTURE_NOW),
    );
    expect(leo.stages[1].cards.every((card) => !card.onViewer)).toBe(true);
    expect(leo.waitingOnViewer).toEqual({ value: 1, of: 3, unit: 'waits on you' });
  });

  it('names fewer cards as it shrinks and says how many it leaves out', () => {
    const small = ready(boardFace(page, '1x1', TEAM_FIXTURE_NOW));
    expect(small.stages.map((stage) => stage.cards.length)).toEqual([0, 0, 0, 0]);
    expect(small.stages.map((stage) => stage.hiddenCount)).toEqual([2, 3, 0, 1]);
    const wide = ready(boardFace(page, 'wide', TEAM_FIXTURE_NOW));
    expect(wide.stages.map((stage) => stage.hiddenCount)).toEqual([1, 2, 0, 0]);
  });

  it('is loading or failed with the read, never an empty board', () => {
    const reads = (board: ReturnType<typeof readOf>) => ({ ...page.reads, board });
    const loading = boardFace({ ...page, reads: reads(readOf(true, null)) }, 'large');
    expect(loading.state).toBe('loading');
    const failed = { state: 'failed', sentence: BOARD_FAILED };
    expect(boardFace({ ...page, reads: reads(readOf(false, 'x')) }, 'large')).toEqual(failed);
    expect(boardFace({ ...page, board: null }, 'large')).toEqual(failed);
  });

  it('is empty only when the board and the messages are both known to hold nothing', () => {
    const none = { tasks: [], workItems: [] };
    expect(boardFace({ ...page, board: none, pendingOutbound: 0 }, 'large').state).toBe('empty');
    const unknown = ready(boardFace({ ...page, board: none, pendingOutbound: null }, 'large'));
    expect(unknown.note).toBe(OUTBOUND_UNKNOWN);
    expect(unknown.waitingOnViewer).toMatchObject({ value: 0, of: 0 });
  });
});

describe('boardPipelineModel', () => {
  const fullView: StencilView = { size: cardSize(2, 2), sizeClass: 'large', visibility: 'full' };

  it('maps board stages into pipeline stages and appends outbound unknown note in full view', () => {
    const face = boardFace({ ...page, pendingOutbound: null }, 'large', TEAM_FIXTURE_NOW);
    const model = boardPipelineModel(face, fullView);
    expect(model.stages).toEqual([
      { id: 'open', label: 'Proposed by Phil', count: 2 },
      { id: 'waiting', label: 'Waiting for approval', count: 2 },
      { id: 'in_progress', label: 'Doing', count: 0 },
      { id: 'done', label: 'Done', count: 1 },
    ]);
    expect(model.line).toBe(`1 of 2 waits on you · ${OUTBOUND_UNKNOWN}`);
    expect(model.action).toEqual({ label: 'Open board' });
  });

  it('keeps summary line totals-only and falls back cleanly on non-ready faces', () => {
    const face = boardFace({ ...page, pendingOutbound: null }, 'large', TEAM_FIXTURE_NOW);
    const summary = boardPipelineModel(face, { ...fullView, visibility: 'summary' });
    expect(summary.line).toBe('1 of 2 waits on you · Totals only.');
    const failed = boardPipelineModel({ state: 'failed', sentence: BOARD_FAILED }, fullView);
    expect(failed.stages.every((s) => s.count === 0)).toBe(true);
    expect(failed.line).toBe(BOARD_FAILED);
    expect(failed.zeroLine).toBe(BOARD_FAILED);
  });

  it('never uses Nothing on the board yet when outbound failed on an otherwise empty board', () => {
    const face = boardFace(
      { ...page, board: { tasks: [], workItems: [] }, pendingOutbound: null },
      'large',
      TEAM_FIXTURE_NOW,
    );
    const model = boardPipelineModel(face, fullView);
    expect(model.zeroLine).toBe(OUTBOUND_UNKNOWN);
    expect(model.zeroLine).not.toBe('Nothing on the board yet.');
  });
});
