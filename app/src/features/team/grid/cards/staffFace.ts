/**
 * Staff (`staff`): the people on the team, how many can approve, and the invitations still
 * out. "Can approve" is the role floor the server enforces (`canDecideRoutedWork`), read here
 * only to show it. The workspace read behind the roster has no state of its own, so an empty
 * roster says it may not have arrived instead of claiming nobody. Pure.
 */
import type { FigureModel, StencilView } from '@features/widgets';
import { canDecideRoutedWork, effectiveOperatorRole } from '@lib/operatorRole';
import { pendingInvitesOf, staffOf, type TeamPageData } from '../data/teamPageData';
import { SUMMARY_LINE, countText, plural, type FaceCount, type FaceModel } from './faceModel';

export const ROSTER_EMPTY = 'Nobody on the roster yet, or it has not loaded.';

export interface StaffReady {
  /** Teammates with an active membership, of everyone on the roster. */
  people: FaceCount;
  /** Teammates with an account whose role may decide routed work, of the active teammates. */
  canApprove: FaceCount;
  /** Invitations waiting for an answer, of every invitation the workspace holds. */
  pendingInvites: FaceCount;
  /** People the organization lists who have no account yet. */
  listedCount: number;
  /** Under the number: who can approve and what is still out. */
  line: string;
}

export type StaffFace = FaceModel<StaffReady>;

export type StaffFaceInput = Pick<TeamPageData, 'team' | 'invitations'>;

/** The Staff face: people on the team, who among them can approve, and pending invites. */
export function staffFace(input: StaffFaceInput): StaffFace {
  const { active, listed } = staffOf(input.team);
  const onRoster = active.length + listed.length;
  if (onRoster === 0) return { state: 'empty', sentence: ROSTER_EMPTY };

  const approvers = active.filter(
    (member) => Boolean(member.profile_id) && canDecideRoutedWork(effectiveOperatorRole(member)),
  ).length;
  const pending = pendingInvitesOf(input.invitations).length;
  const invites =
    pending === 0
      ? 'No invites pending.'
      : `${pending} ${plural(pending, 'invite is', 'invites are')} pending.`;
  return {
    state: 'ready',
    people: {
      value: active.length,
      of: onRoster,
      unit: plural(active.length, 'person', 'people'),
    },
    canApprove: { value: approvers, of: active.length, unit: 'can approve' },
    pendingInvites: {
      value: pending,
      of: input.invitations.length,
      unit: plural(pending, 'invite pending', 'invites pending'),
    },
    listedCount: listed.length,
    line: `${approvers} can approve. ${invites}`,
  };
}

/** Stencil model for `staff` (`figure`). Counts and role totals only. */
export function staffFigureModel(face: StaffFace, view: StencilView): FigureModel {
  if (face.state !== 'ready') {
    return {
      value: { display: '0', unit: 'people', zero: true },
      line: face.state === 'empty' ? face.sentence : ROSTER_EMPTY,
      action: { label: 'Open staff' },
    };
  }
  return {
    value: {
      display: countText(face.people.value),
      unit: `of ${countText(face.people.of)} ${face.people.unit}`,
      zero: face.people.value === 0,
    },
    status: {
      label: `${face.canApprove.value} of ${face.canApprove.of} ${face.canApprove.unit}`,
      tone: face.canApprove.value > 0 ? 'ok' : 'warn',
    },
    line: view.visibility === 'summary' ? `${face.line} ${SUMMARY_LINE}` : face.line,
    action: { label: 'Open staff' },
  };
}
