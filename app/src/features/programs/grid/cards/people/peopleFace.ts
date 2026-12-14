/**
 * People (`people`, from the gallery): what its face shows at each size. The number is the
 * people served in the last 30 days, the one count of people the server holds
 * (`people_served_count`): numbers only, each person once however many programs serve them,
 * restricted people counted and never named. It is not People enrolled, so the face always
 * names the window it counts. The page cannot tell this count loading from failing, so
 * until it arrives the face says it is not available and shows no number. Pure.
 */
import type { FigureModel, StencilView } from '@features/widgets';
import type { PeopleServed } from '../../../hooks/usePeopleServed';
import type { ProgramsPageData } from '../../data/programsPageData';
import {
  countText,
  plural,
  readNotReady,
  type FaceFigure,
  type FaceModel,
  type FaceSize,
} from '../faceModel';

export const SERVED_MISSING = 'People served in the last 30 days is not available right now.';

export interface PeopleReady {
  /** People served in the last 30 days. Null when the count has not arrived. */
  figure: FaceFigure | null;
  line: string;
}

export type PeopleFace = FaceModel<PeopleReady>;

export type PeopleFaceInput = Pick<ProgramsPageData, 'programs' | 'reads' | 'peopleServed'>;

const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0;

const counted = (count: number, one: string, many: string): string =>
  `${count.toLocaleString('en-US')} ${plural(count, one, many)}`;

/** The count as the server sent it, or null when it is absent or not a count at all. */
function heldServed(served: PeopleServed | null): PeopleServed | null {
  if (!served) return null;
  const figures = [served.active_people, served.enrollments, served.service_events];
  return figures.every(isCount) ? served : null;
}

/** The People face: people served in the last 30 days, and from wide up what was recorded. */
export function peopleFace(input: PeopleFaceInput, size: FaceSize): PeopleFace {
  const notReady = readNotReady(input.reads.programs, 'Could not load your programs.');
  if (notReady) return notReady;
  if (input.programs.length === 0) {
    return { state: 'empty', sentence: 'No programs yet, so nobody has been served.' };
  }
  const served = heldServed(input.peopleServed);
  if (!served) return { state: 'ready', figure: null, line: SERVED_MISSING };
  const { active_people: count, enrollments, service_events: services } = served;
  if (count === 0 && enrollments === 0 && services === 0) {
    return { state: 'empty', sentence: 'No one served in the last 30 days.' };
  }
  const recorded = `${counted(enrollments, 'enrollment', 'enrollments')} and ${counted(services, 'service', 'services')} recorded`;
  return {
    state: 'ready',
    figure: { value: count, unit: plural(count, 'person', 'people') },
    line:
      size === '1x1'
        ? 'Served in the last 30 days.'
        : `Served in the last 30 days, with ${recorded}.`,
  };
}

/** Stencil figure model for People (`people`). */
export function peopleFigureModel(
  input: PeopleFaceInput,
  view: Pick<StencilView, 'sizeClass'>,
): FigureModel {
  const face = peopleFace(input, view.sizeClass);
  if (face.state !== 'ready') {
    return {
      value: { display: '0', unit: 'people', zero: true },
      line: SERVED_MISSING,
    };
  }
  if (!face.figure) {
    return {
      value: { display: 'Count pending' },
      status: { label: 'Last 30 days', tone: 'ok' },
      line: face.line,
    };
  }
  return {
    value: {
      display: countText(face.figure.value),
      unit: face.figure.unit,
      zero: face.figure.value === 0,
    },
    status: { label: 'Last 30 days', tone: 'ok' },
    line: face.line,
  };
}
