/**
 * Pure face model for `volunteers` (`figure` stencil).
 * Per DR-006, unknown is never rendered as zero: when no active workspace volunteer
 * or intern seat exists in `team`, the figure displays `'Roster and hours'` with `zero`
 * omitted so an unread community roster never reads as 0.
 */
import type { FigureModel, StencilView } from '@features/widgets';
import type { TeamRosterRow } from '../../internal/components/routing/routingModel';
import { SUMMARY_LINE, countText, plural } from './faceModel';

const VOLUNTEER_SEAT_ROLES: ReadonlySet<string> = new Set(['volunteer', 'intern']);

export interface VolunteersDoorSummary {
  headline: string;
  pill: string | null;
  detail: string;
}

/** Counts active workspace volunteer/intern seats when present with their roster denominator. */
export function volunteersDoorSummary(team: readonly TeamRosterRow[]): VolunteersDoorSummary {
  const workspaceVolunteers = team.filter(
    (member) => member.status === 'active' && VOLUNTEER_SEAT_ROLES.has(member.role ?? ''),
  ).length;
  if (workspaceVolunteers > 0) {
    return {
      headline: `${workspaceVolunteers} of ${team.length} workspace ${plural(workspaceVolunteers, 'seat', 'seats')}`,
      pill: 'Workspace access',
      detail: 'Community volunteer roster and logged hours load when you open Volunteers.',
    };
  }
  return {
    headline: 'Roster and hours',
    pill: null,
    detail:
      'Community volunteers and logged hours load inside this card, so an unread roster never reads as zero.',
  };
}

/** Stencil model for `volunteers` (`figure`). Never outputs `0` or `zero: true` for unknown count. */
export function volunteersFigureModel(
  team: readonly TeamRosterRow[],
  view: StencilView,
): FigureModel {
  const workspaceVolunteers = team.filter(
    (member) => member.status === 'active' && VOLUNTEER_SEAT_ROLES.has(member.role ?? ''),
  ).length;
  if (workspaceVolunteers > 0) {
    return {
      value: {
        display: countText(workspaceVolunteers),
        unit: `of ${countText(team.length)} workspace ${plural(workspaceVolunteers, 'seat', 'seats')}`,
      },
      status: { label: 'Workspace access', tone: 'ok' },
      line:
        view.visibility === 'summary'
          ? `Community volunteer roster and logged hours load inside Volunteers. ${SUMMARY_LINE}`
          : 'Community volunteer roster and logged hours load when you open Volunteers.',
      action: { label: 'Open Volunteers' },
    };
  }
  return {
    value: { display: 'Roster and hours' },
    line:
      view.visibility === 'summary'
        ? `Community volunteer roster loads inside this card. ${SUMMARY_LINE}`
        : 'Community volunteers and logged hours load inside this card, so an unread roster never reads as zero.',
    action: { label: 'Open Volunteers' },
  };
}
