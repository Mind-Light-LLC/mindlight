/**
 * The Pipeline face (pages.md `applications`: 2x1 to 4x2, default 4x1; GR-15). It counts
 * the rows today's applications lens lists, so every number is a count of rows its pop-up
 * shows: open applications by trail stage, what the ones under way ask, and the wins. Pure.
 */
import type { PipelineModel } from '@features/widgets';
import { applicationsInLens } from '../../../workspace-v2/portfolio/applicationsLensViews';
import type { EnrichedApplicationRow } from '../../../workspace-v2/portfolio/applicationDisplay';
import { applicationTitle } from '../../../workspace-v2/portfolio/applicationDisplay';
import { resolveApplicationDeadline } from '../../../workspace-v2/portfolio/deadlineModel';
import {
  formatCompactAmount,
  isOpenStatus,
  toDisplayStatus,
} from '../../../workspace-v2/portfolio/statusModel';
import { TRAIL_STAGE_LABELS, trailStageIndex } from '../../../workspace-v2/portfolio/trailStage';
import { applicationsNotReady, isInProgress, moreInFullList, plural } from './pipelineModel';
import type { ApplicationsInput as Input } from './pipelineModel';
import type { FaceFigure, FaceModel, FaceRow, FaceSize } from './pipelineModel';

export const TRAIL_STAGE_IDS = [
  'requirements',
  'write',
  'green-light',
  'submit-export',
  'hear-back',
] as const;

export type TrailStageId = (typeof TRAIL_STAGE_IDS)[number];

/** One step of the trail, its open applications, and its bar against the fullest step. */
export interface StageCount {
  label: string;
  count: number;
  share: number;
}

export interface PipelineReady {
  /** Open applications, drawn one column wide (1x1 and tall) where the steps do not fit. */
  figure: FaceFigure | null;
  stages: StageCount[];
  /** What the applications under way ask, from the amounts the record holds. */
  line: string;
  won: string | null;
  /** Large only: the applications in progress, in the lens's order, and the rest. */
  rows: FaceRow[];
  more: string | null;
}

export type PipelineFace = FaceModel<PipelineReady>;

/** A zero is how some paths write "no amount", so only a positive figure is an ask. */
function amountOf(row: EnrichedApplicationRow): number | null {
  const amount = row.amount_requested;
  return typeof amount === 'number' && Number.isFinite(amount) && amount > 0 ? amount : null;
}

function stageCounts(open: EnrichedApplicationRow[]): StageCount[] {
  const counts = TRAIL_STAGE_LABELS.map(() => 0);
  for (const row of open) counts[trailStageIndex(row)] += 1;
  const fullest = Math.max(...counts);
  return TRAIL_STAGE_LABELS.map((label, index) => ({
    label,
    count: counts[index],
    share: fullest === 0 ? 0 : Math.round((counts[index] / fullest) * 100),
  }));
}

/** Under way: past Requirements and not decided. A saved match asks for nothing yet. */
function askedLine(open: EnrichedApplicationRow[]): string {
  const underWay = open.filter((row) => trailStageIndex(row) >= 1);
  if (underWay.length === 0) return 'Nothing is under way yet.';
  const amounts = underWay.map(amountOf).filter((amount): amount is number => amount !== null);
  if (amounts.length === 0) return 'No amount asked is on record yet.';
  const total = formatCompactAmount(amounts.reduce((sum, amount) => sum + amount, 0));
  const counted =
    amounts.length === underWay.length
      ? `${amounts.length} ${plural(amounts.length, 'application', 'applications')}`
      : `${amounts.length} of ${underWay.length} applications`;
  return `${total} asked across ${counted} under way.`;
}

function wonLine(listed: EnrichedApplicationRow[]): string | null {
  const keys = listed.map((row) => toDisplayStatus(row.status).key);
  const awarded = keys.filter((key) => key === 'awarded').length;
  const decided = awarded + keys.filter((key) => key === 'declined').length;
  return decided === 0 ? null : `Won ${awarded} of ${decided} decided.`;
}

function toRow(row: EnrichedApplicationRow, now: Date): FaceRow {
  const deadline = resolveApplicationDeadline(row, now);
  const amount = amountOf(row);
  const stage = TRAIL_STAGE_LABELS[trailStageIndex(row)];
  return {
    applicationId: row.id,
    title: applicationTitle(row),
    meta: amount === null ? stage : `${stage} · ${formatCompactAmount(amount)} asked`,
    when: deadline.label,
    late: deadline.late,
  };
}

/** The trail's steps, then the applications in progress as the card grows. */
export function pipelineFace(input: Input, size: FaceSize, now = new Date()): PipelineFace {
  const notReady = applicationsNotReady(input);
  if (notReady) return notReady;
  const listed = applicationsInLens(input.applications, null, now);
  if (listed.length === 0) return { state: 'empty', sentence: 'No applications yet.' };
  const open = listed.filter((row) => isOpenStatus(row.status));
  const inProgress = listed.filter(isInProgress);
  const large = size === 'large';
  const steps = large || size === 'wide';
  const rows = large ? inProgress.slice(0, 4).map((row) => toRow(row, now)) : [];
  const unit = plural(open.length, 'open application', 'open applications');
  return {
    state: 'ready',
    figure: steps ? null : { value: open.length, unit },
    stages: steps ? stageCounts(open) : [],
    line: askedLine(open),
    won: wonLine(listed),
    rows,
    more: large ? moreInFullList(inProgress.length - rows.length) : null,
  };
}

/** Stencil model for the Pipeline card: 5 stages with counts and compact ask sums. */
export function pipelineStencilModel(input: Input, now = new Date()): PipelineModel {
  const notReady = applicationsNotReady(input);
  if (notReady) {
    return {
      stages: [],
      line: 'No applications yet.',
      zeroLine: 'No open applications right now.',
    };
  }
  const listed = applicationsInLens(input.applications, null, now);
  if (listed.length === 0) {
    return {
      stages: [],
      line: 'No applications yet.',
      zeroLine: 'No open applications right now.',
    };
  }
  const open = listed.filter((row) => isOpenStatus(row.status));
  const counts = TRAIL_STAGE_LABELS.map(() => 0);
  const sums = TRAIL_STAGE_LABELS.map(() => 0);
  for (const row of open) {
    const idx = trailStageIndex(row);
    counts[idx] += 1;
    const amount = amountOf(row);
    if (amount !== null) sums[idx] += amount;
  }
  const stages = TRAIL_STAGE_LABELS.map((label, idx) => ({
    id: TRAIL_STAGE_IDS[idx],
    label,
    count: counts[idx],
    amount: sums[idx] > 0 ? formatCompactAmount(sums[idx]) : undefined,
  }));
  return {
    stages,
    line: [askedLine(open), wonLine(listed)].filter(Boolean).join(' '),
    zeroLine: 'No open applications right now.',
    action: { label: 'Open pipeline' },
  };
}
