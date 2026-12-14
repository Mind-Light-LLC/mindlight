/**
 * Board (`board`): the four stages under the names the live Board draws, how many cards
 * stand in each, the newest of each, and how many wait on the viewer. The cards come from
 * `boardModel.ts`. Like that model the face only decides what to show: whether an approval
 * counts is the server's call, never the browser's. Pure.
 */
import type { PipelineModel, StencilView } from '@features/widgets';
import {
  buildBoard,
  cardsByStage,
  viewerFromTeam,
  waitsOnViewer,
  type BoardCard,
  type BoardStage,
} from '../../internal/components/board/boardModel';
import type { TeamPageData } from '../data/teamPageData';
import {
  SUMMARY_LINE,
  plural,
  readNotReady,
  type FaceCount,
  type FaceModel,
  type FaceSize,
} from './faceModel';

/** The stages in the order and words `BoardColumn.tsx` draws them. A test holds the two together. */
export const BOARD_FACE_STAGES: readonly { id: BoardStage; label: string }[] = [
  { id: 'open', label: 'Proposed by Phil' },
  { id: 'waiting', label: 'Waiting for approval' },
  { id: 'in_progress', label: 'Doing' },
  { id: 'done', label: 'Done' },
];

export const BOARD_FAILED = 'Could not load the board.';
export const OUTBOUND_UNKNOWN = 'Messages waiting to send could not be counted.';

export interface BoardFaceCard {
  id: string;
  title: string;
  kind: BoardCard['kind'];
  /** The routed kind of work, when the card carries one. */
  capability: string | null;
  personName: string | null;
  /** True when the viewer may decide it now. */
  onViewer: boolean;
}

export interface BoardFaceStage {
  id: BoardStage;
  label: string;
  /** What stands in this stage, of everything on the board. */
  count: FaceCount;
  /** The newest cards of the stage. */
  cards: BoardFaceCard[];
  /** What stands in this stage and is not named on the face. */
  hiddenCount: number;
}

export interface BoardReady {
  stages: BoardFaceStage[];
  /** What the viewer may decide now, of everything waiting: the Board's own "Waiting on me". */
  waitingOnViewer: FaceCount;
  /** Set when messages waiting to send could not be read. They are in no count on the face. */
  note: string | null;
}

export type BoardFace = FaceModel<BoardReady>;

export type BoardFaceInput = Pick<
  TeamPageData,
  'board' | 'pendingOutbound' | 'team' | 'userId' | 'reads'
>;

/** How many cards each stage names. 1x1 shows the counts alone. */
const CARDS: Record<FaceSize, number> = { '1x1': 0, wide: 1, tall: 2, large: 2 };

/** The Board face: every stage with its count, then its newest cards as it grows. */
export function boardFace(input: BoardFaceInput, size: FaceSize, now = new Date()): BoardFace {
  const notReady = readNotReady(input.reads.board, BOARD_FAILED);
  if (notReady) return notReady;
  if (!input.board) return { state: 'failed', sentence: BOARD_FAILED };

  const viewer = viewerFromTeam(input.team, input.userId);
  const cards = buildBoard(input.board, input.team, viewer, now);
  // As on the Board, messages waiting to send stand in Waiting for approval, on the viewer's desk.
  const messages = input.pendingOutbound ?? 0;
  const total = cards.length + messages;
  if (total === 0 && input.pendingOutbound !== null) {
    return { state: 'empty', sentence: 'Nothing on the board yet.' };
  }

  const grouped = cardsByStage(cards);
  const stages = BOARD_FACE_STAGES.map(({ id, label }): BoardFaceStage => {
    const count = grouped[id].length + (id === 'waiting' ? messages : 0);
    const shown = grouped[id].slice(0, CARDS[size]);
    return {
      id,
      label,
      count: { value: count, of: total, unit: plural(count, 'card', 'cards') },
      cards: shown.map((card) => ({
        id: card.id,
        title: card.title,
        kind: card.kind,
        capability: card.capability,
        personName: card.personName,
        onViewer: waitsOnViewer(card, viewer),
      })),
      hiddenCount: count - shown.length,
    };
  });
  const onDesk = cards.filter((card) => waitsOnViewer(card, viewer)).length + messages;
  return {
    state: 'ready',
    stages,
    waitingOnViewer: {
      value: onDesk,
      of: grouped.waiting.length + messages,
      unit: plural(onDesk, 'waits on you', 'wait on you'),
    },
    note: input.pendingOutbound === null ? OUTBOUND_UNKNOWN : null,
  };
}

/** Stencil model for `board` (`pipeline`). Summary visibility keeps counts only. */
export function boardPipelineModel(face: BoardFace, view: StencilView): PipelineModel {
  if (face.state !== 'ready') {
    const emptyLine = face.state === 'failed' ? BOARD_FAILED : 'Nothing on the board yet.';
    return {
      stages: BOARD_FACE_STAGES.map((stage) => ({ id: stage.id, label: stage.label, count: 0 })),
      line: emptyLine,
      zeroLine: emptyLine,
      action: { label: 'Open board' },
    };
  }
  const waiting = `${face.waitingOnViewer.value} of ${face.waitingOnViewer.of} ${face.waitingOnViewer.unit}`;
  const line =
    view.visibility === 'summary'
      ? `${waiting} · ${SUMMARY_LINE}`
      : face.note
        ? `${waiting} · ${face.note}`
        : waiting;
  return {
    stages: face.stages.map((stage) => ({
      id: stage.id,
      label: stage.label,
      count: stage.count.value,
    })),
    line,
    zeroLine: face.note ?? 'Nothing on the board yet.',
    action: { label: 'Open board' },
  };
}
