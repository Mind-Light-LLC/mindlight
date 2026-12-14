import type { DocumentThemeStatus, SavedReportRevision } from '@features/artifacts';
import type { GrantChoice, NewReportProps, PreparedDraft } from './ui/types';

export interface ReportListItem {
  artifactId: string;
  title: string;
  version: number;
  updatedAt: string | null;
}

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

export function awardedGrantChoices(grants: readonly unknown[]): GrantChoice[] {
  return grants.flatMap((grant) => {
    const row = record(grant);
    const id = row && text(row.id);
    const status = row && text(row.status)?.toLowerCase();
    if (!row || !id || status !== 'awarded') return [];
    const opportunity = record(row.grant_opportunity);
    return [
      {
        id,
        title:
          text(row.title) ?? text(row.grant_name) ?? text(opportunity?.title) ?? 'Awarded grant',
        funder: text(row.funder_name) ?? text(opportunity?.funder_name) ?? '',
      },
    ];
  });
}

export function listedReports(value: readonly unknown[]): ReportListItem[] {
  return value.flatMap((report) => {
    const row = record(report);
    const artifactId = row && text(row.id);
    const version = row?.version;
    if (!artifactId || !Number.isInteger(version) || Number(version) < 1) return [];
    const updatedAt = text(row.updated_at);
    return [
      {
        artifactId,
        title: text(row.title) ?? 'Untitled report',
        version: Number(version),
        updatedAt: updatedAt && Number.isFinite(Date.parse(updatedAt)) ? updatedAt : null,
      },
    ];
  });
}

export function makeNewReportProps(
  nonprofitId: string,
  organizationName: string,
  actorId: string,
  grants: readonly GrantChoice[],
  theme: DocumentThemeStatus,
): NewReportProps {
  return {
    nonprofitId,
    organizationName,
    actorId,
    theme: theme.theme,
    brandError: Boolean(theme.error),
    awardedGrantIds: grants.map((grant) => grant.id),
    onSaved: () => undefined,
  };
}

export function preparedRevision(
  artifactId: string,
  nonprofitId: string,
  actorId: string,
  doc: PreparedDraft['doc'],
): SavedReportRevision {
  return {
    artifactId,
    nonprofitId,
    checkpointId: 'unsaved',
    version: 0,
    savedAt: '',
    actorId,
    doc,
  };
}
