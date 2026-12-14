/**
 * Timeline (`timeline`): the app's seven-phase plan (`DEFAULT_PHASES`), and which phase the
 * campaign is in. That is not recorded: the plan's dates and ticks are never saved. So the
 * phase arrives as an input that may be absent, and absent, no phase is marked done or
 * current. The record does hold the campaign's start and end dates, so the face says which
 * month of the campaign this is. The rows the Timeline tab draws today are sample copy and
 * no part of this face. Pure: the caller passes the time.
 */
import type { ChecklistModel, ChecklistState, StencilStatus, StencilView } from '@features/widgets';
import { DEFAULT_PHASES } from '../../timeline/phaseData';
import type { CampaignsPageData } from '../data/campaignsPageData';
import { PHASE_MISSING, campaignNotReady, type FaceModel } from './faceModel';

export const NO_DATES = 'No start and end dates are set.';

export interface TimelinePhase {
  id: string;
  name: string;
  /** How long the plan gives the phase ("6-12 months"). A guide, not this campaign's dates. */
  duration: string;
  /** `unknown` on every phase until the record holds the current one. */
  state: 'done' | 'current' | 'upcoming' | 'unknown';
}

export interface TimelineReady {
  campaignId: string;
  phases: TimelinePhase[];
  /** Null: the record does not hold the current phase, and `phaseLine` says so. */
  currentPhaseId: string | null;
  phaseLine: string;
  /** Which month of the campaign this is. Null outside its dates, with `spanLine` saying why. */
  span: { month: number; months: number } | null;
  spanLine: string;
}

export type TimelineFace = FaceModel<TimelineReady>;
export type TimelineInput = Pick<CampaignsPageData, 'campaign' | 'phaseId' | 'reads'>;

/** A date as a count of calendar months, in UTC. Null when it is not a date. */
function monthIndex(value: string | null): number | null {
  const time = value ? Date.parse(value) : Number.NaN;
  if (Number.isNaN(time)) return null;
  const date = new Date(time);
  return date.getUTCFullYear() * 12 + date.getUTCMonth();
}

function spanOf(
  startDate: string | null,
  endDate: string | null,
  now: Date,
): Pick<TimelineReady, 'span' | 'spanLine'> {
  const [start, end] = [monthIndex(startDate), monthIndex(endDate)];
  if (start === null || end === null || end < start) return { span: null, spanLine: NO_DATES };
  const today = now.getUTCFullYear() * 12 + now.getUTCMonth();
  if (today < start) return { span: null, spanLine: 'Not started yet.' };
  if (today > end) return { span: null, spanLine: 'Past its end date.' };
  const span = { month: today - start + 1, months: end - start + 1 };
  return { span, spanLine: `Month ${span.month} of ${span.months}.` };
}

/** The Timeline face: the plan's phases with the current one marked, when it is known. */
export function timelineFace(input: TimelineInput, now: Date): TimelineFace {
  const notReady = campaignNotReady(input);
  if (notReady || !input.campaign) return notReady ?? { state: 'loading' };
  const { campaign } = input;
  const current = DEFAULT_PHASES.findIndex((phase) => phase.id === input.phaseId);
  const stateAt = (index: number): TimelinePhase['state'] => {
    if (current < 0) return 'unknown';
    if (index === current) return 'current';
    return index < current ? 'done' : 'upcoming';
  };
  return {
    state: 'ready',
    campaignId: campaign.id,
    phases: DEFAULT_PHASES.map((phase, index) => ({
      id: phase.id,
      name: phase.name,
      duration: phase.duration,
      state: stateAt(index),
    })),
    currentPhaseId: current < 0 ? null : DEFAULT_PHASES[current].id,
    phaseLine: current < 0 ? PHASE_MISSING : `Now in ${DEFAULT_PHASES[current].name}.`,
    ...spanOf(campaign.startDate, campaign.endDate, now),
  };
}

const PHASE_CHECKLIST_STATE: Record<TimelinePhase['state'], ChecklistState> = {
  done: 'done',
  current: 'due',
  upcoming: 'todo',
  unknown: 'todo',
};

const PHASE_CHECKLIST_STATUS: Record<TimelinePhase['state'], StencilStatus> = {
  done: { label: 'Done', tone: 'ok' },
  current: { label: 'Current', tone: 'warn' },
  upcoming: { label: 'Upcoming', tone: 'quiet' },
  unknown: { label: 'Unrecorded', tone: 'quiet' },
};

/** Maps a `TimelineFace` onto `ChecklistModel`, hiding phase rows at `summary` visibility. */
export function timelineChecklistModel(face: TimelineFace, view: StencilView): ChecklistModel {
  if (face.state !== 'ready') {
    return {
      done: 0,
      total: 0,
      items: [],
      zeroLine: PHASE_MISSING,
      action: { label: 'Open timeline' },
    };
  }
  const done = face.phases.filter((phase) => phase.state === 'done').length;
  return {
    done,
    total: face.phases.length,
    items:
      view.visibility === 'summary'
        ? []
        : face.phases.map((phase) => ({
            id: phase.id,
            title: phase.name,
            detail:
              phase.state === 'current' ? `${phase.duration} · ${face.spanLine}` : phase.duration,
            state: PHASE_CHECKLIST_STATE[phase.state],
            status: PHASE_CHECKLIST_STATUS[phase.state],
          })),
    zeroLine: PHASE_MISSING,
    action: { label: 'Open timeline' },
  };
}
