/**
 * Leadership on record (`leadership`): the chief executive and the board chair as the
 * organization's record holds them, each with since when and whether a person on the team
 * provided it or it was only read from a source. Settings keeps this model behind
 * `orgRecordModelV2Enabled`; with the gate off this face is `hidden`, so the card stays
 * dark where Settings does. A seat with nobody on record is null, never a guess. Pure.
 */
import type { RosterModel, StencilView } from '@features/widgets';
import {
  groupGovernanceTenures,
  type GovernanceTenureEntry,
} from '@lib/orgRecord/wikidataOrgModel';
import type { TeamPageData } from '../data/teamPageData';
import { plural, readNotReady, type FaceCount, type FaceModel } from './faceModel';

export const LEADERSHIP_FAILED = 'Could not load the organization record.';
export const LEADERSHIP_EMPTY = 'No chief executive or board chair on the record yet.';

export interface LeadershipHolder {
  /** The fact on the record, for the confirm action a later cell adds. */
  assertionId: string;
  name: string;
  /** The date the tenure began, as the record holds it. Null when it holds none. */
  since: string | null;
  /** True when someone on the team provided it. False when it was only read from a source. */
  confirmed: boolean;
  /** Where the record read it from, as the record names the source. */
  sourceSystem: string;
}

export interface LeadershipSeat {
  role: GovernanceTenureEntry['role'];
  label: string;
  /** Null when the record names nobody in this seat. */
  holder: LeadershipHolder | null;
}

export interface LeadershipReady {
  /** Chief executive, then board chair. */
  seats: LeadershipSeat[];
  /** Seats with someone on record, of the two the face shows. */
  onRecord: FaceCount;
  /** Seats a person on the team confirmed, of those on record. */
  confirmed: FaceCount;
}

/** `hidden` under the Settings gate; otherwise loading, failed, empty or ready. */
export type LeadershipFace = { state: 'hidden' } | FaceModel<LeadershipReady>;

export type LeadershipFaceInput = Pick<TeamPageData, 'orgRecordVisible' | 'orgFacts' | 'reads'>;

function holderOf(tenure: GovernanceTenureEntry | null): LeadershipHolder | null {
  if (!tenure) return null;
  return {
    assertionId: tenure.id,
    name: tenure.personName,
    since: tenure.startDate,
    confirmed: tenure.providedOrInferred === 'provided',
    sourceSystem: tenure.sourceSystem,
  };
}

/** The Leadership face: who the record names in each seat, and how it knows. */
export function leadershipFace(input: LeadershipFaceInput): LeadershipFace {
  if (!input.orgRecordVisible) return { state: 'hidden' };
  const notReady = readNotReady(input.reads.orgRecord, LEADERSHIP_FAILED);
  if (notReady) return notReady;
  if (!input.orgFacts) return { state: 'failed', sentence: LEADERSHIP_FAILED };

  const governance = groupGovernanceTenures(input.orgFacts);
  const seats: LeadershipSeat[] = [
    {
      role: 'chief_executive',
      label: 'Chief executive',
      holder: holderOf(governance.currentChiefExecutive),
    },
    { role: 'chairperson', label: 'Board chair', holder: holderOf(governance.currentChairperson) },
  ];
  const held = seats.filter((seat) => seat.holder !== null).length;
  if (held === 0) return { state: 'empty', sentence: LEADERSHIP_EMPTY };
  const confirmed = seats.filter((seat) => seat.holder?.confirmed).length;
  return {
    state: 'ready',
    seats,
    onRecord: { value: held, of: seats.length, unit: plural(held, 'seat', 'seats') + ' on record' },
    confirmed: { value: confirmed, of: held, unit: 'confirmed' },
  };
}

const SOURCE_LABELS: Record<string, string> = {
  irs_990: 'IRS 990',
  irs_990pf: 'IRS 990-PF',
  irs_990ez: 'IRS 990-EZ',
  wikidata: 'Wikidata',
  propublica: 'ProPublica',
  workspace: 'Workspace',
  manual: 'Manual entry',
};

/** Translates raw record source keys such as `irs_990` into plain language. */
export function humanizeSourceSystem(sourceSystem: string): string {
  const key = sourceSystem.trim().toLowerCase();
  if (SOURCE_LABELS[key]) return SOURCE_LABELS[key];
  const cleaned = sourceSystem.trim().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
  return cleaned || 'Record filing';
}

/** Stencil model for `leadership` (`roster`). Withholds holder names at summary visibility. */
export function leadershipRosterModel(face: LeadershipFace, view: StencilView): RosterModel {
  if (face.state !== 'ready') {
    return {
      total: 0,
      unit: 'seats on record',
      members: [],
      byStatus: [],
      zeroLine: face.state === 'failed' ? LEADERSHIP_FAILED : LEADERSHIP_EMPTY,
      action: { label: 'Edit in Settings' },
    };
  }
  const confirmedCount = face.seats.filter((seat) => seat.holder?.confirmed).length;
  const fromFilingCount = face.seats.filter((seat) => seat.holder && !seat.holder.confirmed).length;
  const unrecordedCount = face.seats.filter((seat) => !seat.holder).length;
  const byStatus: RosterModel['byStatus'][number][] = [];
  if (confirmedCount > 0) {
    byStatus.push({ label: 'Confirmed', tone: 'ok', count: confirmedCount });
  }
  if (fromFilingCount > 0) {
    byStatus.push({ label: 'From filing', tone: 'quiet', count: fromFilingCount });
  }
  if (unrecordedCount > 0) {
    byStatus.push({ label: 'Not on record', tone: 'warn', count: unrecordedCount });
  }

  const members: RosterModel['members'][number][] =
    view.visibility === 'summary'
      ? []
      : face.seats.map((seat) => {
          if (!seat.holder) {
            return {
              id: seat.role,
              title: seat.label,
              detail: 'Not on record',
              status: { label: 'Not on record', tone: 'warn' as const },
              kind: 'person' as const,
            };
          }
          return {
            id: seat.role,
            title: seat.holder.name,
            detail: seat.holder.since
              ? `${seat.label} · Since ${seat.holder.since.slice(0, 4)}`
              : seat.label,
            status: seat.holder.confirmed
              ? { label: 'Confirmed', tone: 'ok' as const }
              : {
                  label: `From ${humanizeSourceSystem(seat.holder.sourceSystem)}`,
                  tone: 'quiet' as const,
                },
            kind: 'person' as const,
          };
        });

  return {
    total: face.onRecord.value,
    unit: `of ${face.onRecord.of} ${face.onRecord.unit}`,
    members,
    byStatus,
    zeroLine: LEADERSHIP_EMPTY,
    action: { label: 'Open leadership' },
  };
}
