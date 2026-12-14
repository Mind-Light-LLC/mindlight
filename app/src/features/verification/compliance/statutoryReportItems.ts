/**
 * Statutory filing obligation builders (IRS Form 990 series and California AG Form RRF-1)
 * for the Compliance Next Report Owed model (GR-13). Pure; zero IO.
 */
import type { OrgAssertionRow } from '@api';
import type { Obligation } from '@mindlight/compliance';
import { currentFacts } from '../grid/data/compliancePageData';
import {
  formatObligationTiming,
  makeObligationCitation,
  normalizeIsoDay,
  type ReportObligationItem,
} from './nextReportOwedModel';

const str = (row: Record<string, unknown> | null | undefined, key: string): string | null => {
  const v = row?.[key];
  return typeof v === 'string' && v.trim().length > 0 ? v.trim() : null;
};

const asObj = (value: unknown): Record<string, unknown> | null => {
  const target: unknown = Array.isArray(value) ? value[0] : value;
  return typeof target === 'object' && target !== null ? (target as Record<string, unknown>) : null;
};

export function isCaliforniaOrg(nonprofit: Record<string, unknown> | null): boolean {
  const rawState = (str(nonprofit, 'state') ?? '').toUpperCase();
  const country = (str(nonprofit, 'jurisdiction_code') ?? 'US').toUpperCase();
  const state = rawState.startsWith(`${country}-`) ? rawState.slice(country.length + 1) : rawState;
  return state === 'CA';
}

export function buildStatutoryReportItems(
  nonprofit: Record<string, unknown> | null,
  orgId: string,
  obligation: Obligation | undefined,
  orgFacts: readonly OrgAssertionRow[],
  asOfDay: string,
): ReportObligationItem[] {
  const out: ReportObligationItem[] = [];
  if (obligation && obligation.status !== 'not_applicable') {
    const dueDate = normalizeIsoDay(obligation.dueAt);
    const filedOnRecord = obligation.status === 'met' && obligation.finding.includes('is on file');
    const keepRow =
      Boolean(dueDate) ||
      obligation.status !== 'unknown' ||
      obligation.finding.includes('fiscal year');
    if (keepRow) {
      const formMatch = /\bForm\s+(990(?:-EZ|-N)?)\b/.exec(obligation.finding);
      const formLabel = formMatch ? `Form ${formMatch[1]}` : 'Form 990 series return';
      out.push({
        id: 'statutory:irs-990',
        kind: 'statutory_filing',
        funderOrAuthority: 'Internal Revenue Service',
        grantOrFilingTitle: `IRS ${formLabel}`,
        reportType: `Annual information return (${obligation.authority.citation})`,
        dueDate,
        ...formatObligationTiming(dueDate, asOfDay, filedOnRecord, 'Fiscal year unrecorded'),
        scheduleNote:
          obligation.status === 'unknown' && dueDate
            ? 'Filing history unrecorded; deadline derived from fiscal year'
            : dueDate
              ? null
              : 'Set fiscal year end to compute statutory due date',
        citation: makeObligationCitation(
          'nonprofits',
          orgId,
          `[nonprofit:${orgId}]`,
          obligation.authority.citation,
        ),
        targetTab: 'financials',
      });
    }
  }

  const fact = currentFacts(orgFacts).get('governance.ca_rrf1_standing');
  if (isCaliforniaOrg(nonprofit) || fact) {
    const structured = asObj(fact?.value_structured);
    const scalar = fact?.value_scalar ?? '';
    const statusText = str(structured, 'status') ?? scalar.split('(')[0]?.trim() ?? '';
    const scalarDate = /\((\d{4}-\d{2}-\d{2})\)/.exec(scalar)?.[1] ?? null;
    const dueDate = normalizeIsoDay(structured?.renewalDate ?? scalarDate);
    const isExempt = statusText.toLowerCase() === 'exempt';
    const timing = formatObligationTiming(dueDate, asOfDay, isExempt, 'Renewal date unrecorded');
    out.push({
      id: 'statutory:ca-rrf1',
      kind: 'statutory_filing',
      funderOrAuthority: 'California Attorney General',
      grantOrFilingTitle: 'CA Registry of Charitable Trusts (Form RRF-1)',
      reportType: 'Annual registration renewal (Cal. Gov. Code 12586)',
      dueDate,
      ...(isExempt ? { ...timing, statusLabel: 'Exempt on record' } : timing),
      scheduleNote: isExempt
        ? 'Marked exempt on record'
        : dueDate
          ? null
          : 'Record renewal date in Where you operate',
      citation: fact
        ? makeObligationCitation(
            'org_assertions',
            fact.id,
            `[assertion:${fact.id}]`,
            'Cal. Gov. Code 12586',
          )
        : makeObligationCitation(
            'nonprofits',
            orgId,
            `[nonprofit:${orgId}]`,
            'Cal. Gov. Code 12586',
          ),
      targetTab: 'verification:jurisdiction',
    });
  }
  return out;
}
