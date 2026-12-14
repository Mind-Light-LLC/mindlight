/**
 * Deterministic model for Bar Step 4 (GR-13: "Know the next report owed").
 * Merges post-award grant reporting obligations with statutory filings (Form 990, CA RRF-1),
 * attaches `[record:<table>/<id>]` citations, and ranks deterministically. Pure; zero IO.
 */
import type { OrgAssertionRow } from '@api';
import { orgLocalDate, utcDateOnly } from '@lib/orgLocalDate';
import type { CompliancePosture } from '@mindlight/compliance';
import type { ComplianceRead } from '../grid/data/compliancePageData';
import { extractGrantReportItems } from './grantReportItems';
import { buildStatutoryReportItems } from './statutoryReportItems';

export type ObligationCitationTable =
  | 'grant_milestones'
  | 'grant_application_milestones'
  | 'nonprofit_grant_applications'
  | 'nonprofit_grants'
  | 'org_assertions'
  | 'nonprofits';

export interface ObligationRecordCitation {
  table: ObligationCitationTable;
  recordId: string;
  marker: string;
  philMarker: string;
  sourceLabel: string;
}

export type ReportObligationUrgency =
  'overdue' | 'due_soon' | 'upcoming' | 'unscheduled' | 'completed';

export type ReportObligationKind = 'grant_report' | 'statutory_filing';

export interface ReportObligationItem {
  id: string;
  kind: ReportObligationKind;
  funderOrAuthority: string;
  grantOrFilingTitle: string;
  reportType: string;
  dueDate: string | null;
  daysRemaining: number | null;
  urgency: ReportObligationUrgency;
  statusLabel: string;
  scheduleNote: string | null;
  citation: ObligationRecordCitation;
  targetTab: 'grants' | 'financials' | 'verification:jurisdiction';
}

export interface AwardReportObligationsSlice {
  read: ComplianceRead;
  applications: readonly Record<string, unknown>[];
  applicationMilestones: readonly Record<string, unknown>[];
  grantMilestones: readonly Record<string, unknown>[];
  grantRecords: readonly Record<string, unknown>[];
}

export interface NextReportOwedInput {
  nonprofit: Record<string, unknown> | null;
  posture: CompliancePosture | null;
  orgFacts: readonly OrgAssertionRow[];
  obligationsRead: ComplianceRead;
  awardReports?: AwardReportObligationsSlice;
}

export type NextReportOwedResult =
  | { state: 'loading' }
  | { state: 'error'; message: string }
  | { state: 'empty'; message: string; completedCount: number; partialError: string | null }
  | {
      state: 'ready';
      nextReport: ReportObligationItem;
      items: ReportObligationItem[];
      activeItems: ReportObligationItem[];
      datedCount: number;
      overdueCount: number;
      dueSoonCount: number;
      unscheduledCount: number;
      completedCount: number;
      partialError: string | null;
    };

export const DUE_SOON_WINDOW_DAYS = 30;
const DAY_MS = 86_400_000;
const ISO_DAY_PREFIX = /^(\d{4})-(\d{2})-(\d{2})(?:$|T|\s)/;
const AWARDED_STATUSES = new Set(['awarded', 'active', 'reporting']);

const str = (row: Record<string, unknown> | null | undefined, key: string): string | null => {
  const v = row?.[key];
  return typeof v === 'string' && v.trim().length > 0 ? v.trim() : null;
};

export function makeObligationCitation(
  table: ObligationCitationTable,
  recordId: string,
  philMarker: string,
  suffix?: string,
): ObligationRecordCitation {
  const sourceLabel = suffix ? `${table}:${recordId} · ${suffix}` : `${table}:${recordId}`;
  return { table, recordId, marker: `[record:${table}/${recordId}]`, philMarker, sourceLabel };
}

export const isAwardedGrantStatus = (status: unknown): boolean =>
  typeof status === 'string' && AWARDED_STATUSES.has(status.trim().toLowerCase());

export function normalizeIsoDay(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const match = ISO_DAY_PREFIX.exec(value.trim());
  if (!match) return null;
  const day = `${match[1]}-${match[2]}-${match[3]}`;
  const parsed = new Date(`${day}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && utcDateOnly(parsed) === day ? day : null;
}

const utcDayMs = (isoDay: string): number =>
  Date.UTC(+isoDay.slice(0, 4), +isoDay.slice(5, 7) - 1, +isoDay.slice(8, 10));

export function formatObligationTiming(
  dueDate: string | null,
  asOfDay: string,
  completed: boolean,
  unscheduledLabel: string,
): { daysRemaining: number | null; urgency: ReportObligationUrgency; statusLabel: string } {
  if (completed) return { daysRemaining: null, urgency: 'completed', statusLabel: 'Completed' };
  if (!dueDate)
    return { daysRemaining: null, urgency: 'unscheduled', statusLabel: unscheduledLabel };
  const days = Math.round((utcDayMs(dueDate) - utcDayMs(asOfDay)) / DAY_MS);
  if (days < 0) {
    const n = Math.abs(days);
    return {
      daysRemaining: days,
      urgency: 'overdue',
      statusLabel: `Overdue by ${n} ${n === 1 ? 'day' : 'days'}`,
    };
  }
  if (days === 0) return { daysRemaining: 0, urgency: 'due_soon', statusLabel: 'Due today' };
  const urgency = days <= DUE_SOON_WINDOW_DAYS ? 'due_soon' : 'upcoming';
  return {
    daysRemaining: days,
    urgency,
    statusLabel: `Due in ${days} ${days === 1 ? 'day' : 'days'}`,
  };
}

export function compareReportObligations(a: ReportObligationItem, b: ReportObligationItem): number {
  const doneDiff = (a.urgency === 'completed' ? 1 : 0) - (b.urgency === 'completed' ? 1 : 0);
  if (doneDiff !== 0) return doneDiff;
  const datedDiff = (a.dueDate !== null ? 0 : 1) - (b.dueDate !== null ? 0 : 1);
  if (datedDiff !== 0) return datedDiff;
  if (a.daysRemaining !== null && b.daysRemaining !== null && a.daysRemaining !== b.daysRemaining) {
    return a.daysRemaining - b.daysRemaining;
  }
  if (a.kind !== b.kind) return a.kind === 'grant_report' ? -1 : 1;
  return (
    a.funderOrAuthority.localeCompare(b.funderOrAuthority) ||
    a.grantOrFilingTitle.localeCompare(b.grantOrFilingTitle) ||
    a.id.localeCompare(b.id)
  );
}

export function buildNextReportOwedModel(
  input: NextReportOwedInput,
  asOf: Date = new Date(),
): NextReportOwedResult {
  if (input.obligationsRead.state === 'loading' || input.awardReports?.read.state === 'loading') {
    return { state: 'loading' };
  }
  if (input.obligationsRead.state === 'failed') {
    return {
      state: 'error',
      message: input.obligationsRead.error ?? 'Could not check reporting obligations.',
    };
  }
  const partialError =
    input.awardReports?.read.state === 'failed'
      ? (input.awardReports.read.error ?? 'Could not load grant award reporting milestones.')
      : null;

  const asOfDay = orgLocalDate(asOf, str(input.nonprofit, 'timezone'));
  const orgId = str(input.nonprofit, 'id') ?? 'org';
  const filingOb = input.posture?.obligations.find((ob) => ob.id === 'filing.annual-return');
  const statutory = buildStatutoryReportItems(
    input.nonprofit,
    orgId,
    filingOb,
    input.orgFacts,
    asOfDay,
  );
  const grantItems = extractGrantReportItems(input.awardReports, asOfDay);
  const items = [...grantItems, ...statutory].sort(compareReportObligations);
  const activeItems = items.filter((item) => item.urgency !== 'completed');
  const completedCount = items.length - activeItems.length;

  if (activeItems.length === 0) {
    if (partialError) return { state: 'error', message: partialError };
    return {
      state: 'empty',
      message: 'No upcoming funder reports or statutory filings owed on record.',
      completedCount,
      partialError: null,
    };
  }
  return {
    state: 'ready',
    nextReport: activeItems[0]!,
    items,
    activeItems,
    datedCount: activeItems.filter((i) => i.dueDate !== null).length,
    overdueCount: activeItems.filter((i) => i.urgency === 'overdue').length,
    dueSoonCount: activeItems.filter((i) => i.urgency === 'due_soon').length,
    unscheduledCount: activeItems.filter((i) => i.urgency === 'unscheduled').length,
    completedCount,
    partialError,
  };
}
