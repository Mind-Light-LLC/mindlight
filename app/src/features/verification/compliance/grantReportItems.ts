/**
 * Post-award grant reporting obligation extractor for the Compliance Next Report Owed
 * model (GR-13). Reads awarded applications, Wave 2 report milestones, application
 * milestones, and legacy grant records without inventing dates from cadence prose. Pure.
 */
import {
  formatObligationTiming,
  isAwardedGrantStatus,
  makeObligationCitation,
  normalizeIsoDay,
  type AwardReportObligationsSlice,
  type ReportObligationItem,
} from './nextReportOwedModel';

const COMPLETED_STATUSES = new Set(['done', 'completed', 'submitted', 'filed']);
const IGNORED_STATUSES = new Set(['skipped', 'cancelled', 'dismissed']);
const REPORT_TITLE_RE = /\b(report|reporting|deliverable|closeout|interim|final|narrative)\b/i;

const str = (row: Record<string, unknown> | null | undefined, key: string): string | null => {
  const v = row?.[key];
  return typeof v === 'string' && v.trim().length > 0 ? v.trim() : null;
};

const asObj = (value: unknown): Record<string, unknown> | null => {
  const target: unknown = Array.isArray(value) ? value[0] : value;
  return typeof target === 'object' && target !== null ? (target as Record<string, unknown>) : null;
};

export function extractGrantReportItems(
  slice: AwardReportObligationsSlice | undefined,
  asOfDay: string,
): ReportObligationItem[] {
  if (!slice || slice.read.state !== 'ready') return [];
  const items: ReportObligationItem[] = [];
  const coveredAwards = new Set<string>();

  const pushMilestone = (
    bucket: ReportObligationItem[],
    seen: Set<string>,
    ms: Record<string, unknown>,
    appId: string,
    funder: string,
    grantTitle: string,
    table: 'grant_milestones' | 'grant_application_milestones',
    idPrefix: string,
  ): void => {
    const rawStatus = (str(ms, 'status') ?? 'open').toLowerCase();
    if (IGNORED_STATUSES.has(rawStatus)) return;
    const title = str(ms, 'title') ?? 'Funder report';
    if (table === 'grant_milestones') {
      const kind = (str(ms, 'kind') ?? '').toLowerCase();
      if (kind !== 'report' && !REPORT_TITLE_RE.test(title)) return;
    }
    const msId = str(ms, 'id') ?? `${appId}-${idPrefix}`;
    const dueDate = normalizeIsoDay(ms.due_date);
    const dedupeKey = `${title.toLowerCase()}|${dueDate ?? 'none'}`;
    if (seen.has(dedupeKey)) return;
    seen.add(dedupeKey);
    bucket.push({
      id: `${idPrefix}:${msId}`,
      kind: 'grant_report',
      funderOrAuthority: funder,
      grantOrFilingTitle: grantTitle,
      reportType: title,
      dueDate,
      ...formatObligationTiming(
        dueDate,
        asOfDay,
        COMPLETED_STATUSES.has(rawStatus),
        'Due date unrecorded',
      ),
      scheduleNote: dueDate ? null : 'Milestone has no calendar due date on record',
      citation: makeObligationCitation(table, msId, `[grant_application:${appId}]`),
      targetTab: 'grants',
    });
  };

  for (const app of slice.applications) {
    if (!isAwardedGrantStatus(app.status)) continue;
    const appId = str(app, 'id');
    if (!appId) continue;
    const opp = asObj(app.grant_opportunity);
    const funder = str(opp, 'funder_name') ?? str(app, 'funder_name') ?? 'Unnamed funder';
    const grantTitle =
      str(opp, 'title') ?? str(app, 'grant_name') ?? str(app, 'title') ?? 'Awarded grant';
    coveredAwards.add(`${funder.toLowerCase()}|${grantTitle.toLowerCase()}`);

    const seenMs = new Set<string>();
    const appRows: ReportObligationItem[] = [];
    for (const ms of slice.grantMilestones) {
      if (str(ms, 'application_id') === appId && ms.deleted_at == null) {
        pushMilestone(
          appRows,
          seenMs,
          ms,
          appId,
          funder,
          grantTitle,
          'grant_milestones',
          'grant-ms',
        );
      }
    }
    for (const ms of slice.applicationMilestones) {
      if (str(ms, 'application_id') === appId) {
        pushMilestone(
          appRows,
          seenMs,
          ms,
          appId,
          funder,
          grantTitle,
          'grant_application_milestones',
          'app-ms',
        );
      }
    }
    if (appRows.length > 0) {
      items.push(...appRows);
    } else {
      items.push({
        id: `award-app:${appId}`,
        kind: 'grant_report',
        funderOrAuthority: funder,
        grantOrFilingTitle: grantTitle,
        reportType: 'Post-award funder report',
        dueDate: null,
        daysRemaining: null,
        urgency: 'unscheduled',
        statusLabel: 'Schedule in grant notice',
        scheduleNote: 'Schedule kept in funder grant notice',
        citation: makeObligationCitation(
          'nonprofit_grant_applications',
          appId,
          `[grant_application:${appId}]`,
        ),
        targetTab: 'grants',
      });
    }
  }

  for (const grant of slice.grantRecords) {
    if (!isAwardedGrantStatus(grant.status)) continue;
    const grantId = str(grant, 'id');
    if (!grantId) continue;
    const funder = str(grant, 'funder_name') ?? 'Unnamed funder';
    const grantTitle = str(grant, 'grant_name') ?? str(grant, 'title') ?? 'Awarded grant';
    if (coveredAwards.has(`${funder.toLowerCase()}|${grantTitle.toLowerCase()}`)) continue;
    const reqs = Array.isArray(grant.reporting_requirements) ? grant.reporting_requirements : [];
    const directDue = normalizeIsoDay(grant.report_due_at);
    if (reqs.length > 0) {
      reqs.forEach((raw, idx) => {
        const entry = asObj(raw);
        if (!entry) return;
        const reportType =
          str(entry, 'report') ?? str(entry, 'type') ?? str(entry, 'kind') ?? 'Funder report';
        const dueDate = normalizeIsoDay(entry.due_date ?? entry.due);
        const completed = COMPLETED_STATUSES.has((str(entry, 'status') ?? '').toLowerCase());
        items.push({
          id: `grant-req:${grantId}:${idx}`,
          kind: 'grant_report',
          funderOrAuthority: funder,
          grantOrFilingTitle: grantTitle,
          reportType,
          dueDate,
          ...formatObligationTiming(dueDate, asOfDay, completed, 'Schedule in grant notice'),
          scheduleNote: dueDate ? null : (str(entry, 'cadence') ?? 'Schedule kept in grant record'),
          citation: makeObligationCitation('nonprofit_grants', grantId, `[grant:${grantId}]`),
          targetTab: 'grants',
        });
      });
    } else if (directDue) {
      items.push({
        id: `grant-due:${grantId}`,
        kind: 'grant_report',
        funderOrAuthority: funder,
        grantOrFilingTitle: grantTitle,
        reportType: 'Funder report',
        dueDate: directDue,
        ...formatObligationTiming(directDue, asOfDay, false, 'Schedule in grant notice'),
        scheduleNote: null,
        citation: makeObligationCitation('nonprofit_grants', grantId, `[grant:${grantId}]`),
        targetTab: 'grants',
      });
    }
  }
  return items;
}
