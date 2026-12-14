/**
 * Obligations (`obligations`): how many of the organization's obligations are met, and the
 * same count for each group the card lists. Federal filing, Restricted funds and Governance
 * come from the obligation engine, grouped as today's tabs group them. Reports comes from
 * the organization row, as today's Reports tab reads it. "Not checked" is its own state:
 * an obligation nobody could judge is never counted as met, and never as not met. Pure.
 */
import type { ChecklistModel, ChecklistState, StencilStatus, StencilView } from '@features/widgets';
import type { ObligationStatus } from '@mindlight/compliance';
import { safeExternalHref } from '@lib/url/safeExternalHref';
import {
  buildNextReportOwedModel,
  type NextReportOwedResult,
} from '../../compliance/nextReportOwedModel';
import { groupObligations } from '../../compliance/obligationGroups';
import type { CompliancePageData } from '../data/compliancePageData';
import { figureLine, readNotReady, type FaceFigure, type FaceModel } from './faceModel';

export interface ObligationsTally {
  met: number;
  /** Met today with a deadline close. Counted apart, so "met" never hides one. */
  comingDue: number;
  notMet: number;
  /** Not judged, for want of a record. Never met and never not met. */
  notChecked: number;
  /** Every obligation that binds the organization. One that does not apply is left out. */
  total: number;
}

export interface ObligationsGroupRow extends ObligationsTally {
  key: string;
  title: string;
  /** Today's tab that holds the group's rows. Null for a group no tab shows. */
  tabId: string | null;
}

export interface ObligationsReady {
  /** Obligations met, of every one that binds the organization. */
  figure: FaceFigure;
  /** "7 of 11 met". */
  line: string;
  tally: ObligationsTally;
  groups: ObligationsGroupRow[];
  /** Records the engine could not read, named so the card can say which. */
  unreadableSources: string[];
  /** Ranked Next Report Owed across grant award reports and statutory filings (GR-13). */
  nextReportOwed: NextReportOwedResult;
}

export type ObligationsFace = FaceModel<ObligationsReady>;

export type ObligationsFaceInput = Pick<
  CompliancePageData,
  'posture' | 'nonprofit' | 'unreadableSources' | 'reads'
> &
  Partial<Pick<CompliancePageData, 'orgFacts' | 'awardReports'>>;

/** The engine's domains the card lists, in today's tab order, under the tabs' own labels. */
const ENGINE_GROUPS: ReadonlyArray<readonly [string, string]> = [
  ['filing', 'Federal filing'],
  ['restricted-funds', 'Restricted funds'],
  ['governance', 'Governance'],
];

function tallyOf(statuses: readonly ObligationStatus[]): ObligationsTally {
  const count = (status: ObligationStatus) => statuses.filter((s) => s === status).length;
  const met = count('met');
  const comingDue = count('at_risk');
  const notMet = count('unmet');
  const notChecked = count('unknown');
  return { met, comingDue, notMet, notChecked, total: met + comingDue + notMet + notChecked };
}

/**
 * The Reports group: the annual report, met when its link is on file and not met when it is
 * not, and an outside audit, which the workspace has no record for and so cannot check.
 * With no organization row neither is checked.
 */
export function reportStatuses(nonprofit: ObligationsFaceInput['nonprofit']): ObligationStatus[] {
  if (!nonprofit) return ['unknown', 'unknown'];
  return [safeExternalHref(nonprofit.annual_report_url) ? 'met' : 'unmet', 'unknown'];
}

export function obligationsFace(
  input: ObligationsFaceInput,
  asOf: Date = new Date(),
): ObligationsFace {
  const notReady = readNotReady(input.reads.obligations, 'Could not check your obligations.');
  if (notReady) return notReady;
  const engine = groupObligations(input.posture?.obligations ?? []);
  const statusesOf = (domain: string): ObligationStatus[] =>
    engine.find((group) => group.domain === domain)?.obligations.map((o) => o.status) ?? [];
  const listed = new Set(ENGINE_GROUPS.map(([domain]) => domain));
  // A domain the card does not list still counts, under the engine's own title.
  const extra = engine.filter((group) => !listed.has(group.domain));
  const sets: Array<{
    key: string;
    title: string;
    tabId: string | null;
    statuses: ObligationStatus[];
  }> = [
    ...ENGINE_GROUPS.map(([key, title]) => ({ key, title, tabId: key, statuses: statusesOf(key) })),
    {
      key: 'reports',
      title: 'Reports',
      tabId: 'reports',
      statuses: reportStatuses(input.nonprofit),
    },
    ...extra.map((group) => ({
      key: group.domain,
      title: group.title,
      tabId: null,
      statuses: statusesOf(group.domain),
    })),
  ];
  const tally = tallyOf(sets.flatMap((set) => set.statuses));
  const figure: FaceFigure = { value: tally.met, of: tally.total, unit: 'met' };
  const nextReportOwed = buildNextReportOwedModel(
    {
      nonprofit: input.nonprofit,
      posture: input.posture,
      orgFacts: input.orgFacts ?? [],
      obligationsRead: input.reads.obligations,
      awardReports: input.awardReports,
    },
    asOf,
  );
  return {
    state: 'ready',
    figure,
    line: figureLine(figure),
    tally,
    groups: sets.map(({ statuses, ...group }) => ({ ...group, ...tallyOf(statuses) })),
    unreadableSources: input.unreadableSources,
    nextReportOwed,
  };
}

const UNREADABLE_SOURCE_LABELS: Readonly<Record<string, string>> = {
  irs_filings: 'IRS filings',
  board: 'board records',
  team: 'team roster',
  funds: 'restricted funds',
  grants: 'grants',
  allocations: 'fund allocations',
  attestations: 'policy attestations',
};

export function formatUnreadableSourceName(sourceKey: string): string {
  const trimmed = sourceKey.trim();
  return UNREADABLE_SOURCE_LABELS[trimmed] ?? trimmed.replace(/[_-]+/g, ' ');
}

function groupChecklistMeta(group: ObligationsGroupRow): {
  state: ChecklistState;
  status: StencilStatus;
} {
  if (group.notMet > 0) {
    return { state: 'blocked', status: { label: `${group.notMet} not met`, tone: 'danger' } };
  }
  if (group.comingDue > 0) {
    return { state: 'due', status: { label: `${group.comingDue} coming due`, tone: 'warn' } };
  }
  if (group.notChecked > 0) {
    return { state: 'todo', status: { label: `${group.notChecked} not checked`, tone: 'quiet' } };
  }
  if (group.total === 0) {
    return { state: 'todo', status: { label: 'None active', tone: 'quiet' } };
  }
  return { state: 'done', status: { label: 'All met', tone: 'ok' } };
}

export function obligationsChecklistModel(
  input: ObligationsFaceInput,
  view: Pick<StencilView, 'visibility'>,
  asOf: Date = new Date(),
): ChecklistModel {
  const face = obligationsFace(input, asOf);
  if (face.state !== 'ready') {
    return { done: 0, total: 0, items: [], zeroLine: 'Obligations are not available yet.' };
  }
  if (view.visibility === 'summary') {
    return {
      done: face.tally.met,
      total: face.tally.total,
      items: [],
      zeroLine: 'No obligations apply on record.',
    };
  }
  return {
    done: face.tally.met,
    total: face.tally.total,
    items: face.groups.map((group) => {
      const meta = groupChecklistMeta(group);
      return {
        id: group.key,
        title: group.title,
        detail: group.total === 0 ? 'None on record' : `${group.met} of ${group.total} met`,
        state: meta.state,
        status: meta.status,
      };
    }),
    zeroLine: 'No obligations apply on record.',
    action: { label: 'Review obligations' },
  };
}
