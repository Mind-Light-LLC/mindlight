import { grantsApi, programsApi } from '@api';
import type { SavedReportRevision } from '@features/artifacts';
import { loadReportRequests } from '@features/funder-report';
import { letterheadFrom } from '@lib/export/reportStandards';
import { applicationsNotOnTheBooks, type GrantSourceRow } from '@lib/financial';
import { captureBrandForReport, personLine } from '../reportBrand';
import { buildGrantPipelineSnapshot } from './buildGrantPipelineSnapshot';
import { applicationToGrantRecord, toGrantRecord, type GrantRecord } from './grantPipelineModel';

/**
 * Prepare and save version 1 of a grant pipeline status report. Loaded on the
 * click that needs it, so the grant and program reads, the report contract
 * and the brand capture stay out of the finance bundle until a person asks.
 * The grants and the program names are read here. A failed read is an error.
 */
export interface PrepareGrantPipelineInput {
  nonprofit: Record<string, unknown>;
  actorId: string;
  /** YYYY-MM-DD, the day the report is as of. */
  asOf: string;
  currency: string | null;
}

export interface PreparedGrantPipeline {
  saved: SavedReportRevision;
  issues: string[];
}

export async function readGrantsAndPrograms(nonprofitId: string): Promise<{
  grants: GrantRecord[];
  programNames: Record<string, string>;
}> {
  // Both grant tables: real orgs keep their pipeline in applications (FIN-4).
  // The enriched read is the one select behind the applications cache key and
  // carries the linked opportunity's title, funder and deadline.
  const [grantsRes, applicationsRes, programsRes] = await Promise.all([
    grantsApi.list(nonprofitId),
    grantsApi.listApplicationsEnriched(nonprofitId),
    programsApi.list(nonprofitId),
  ]);
  if (grantsRes.error || applicationsRes.error || programsRes.error)
    throw new Error('The grants could not be read. Reload and try again.');
  type Row = Record<string, unknown> & GrantSourceRow;
  const grantRows = (grantsRes.data ?? []) as Row[];
  const applicationRows = (applicationsRes.data ?? []) as Row[];
  const grants = [
    ...grantRows.map(toGrantRecord),
    ...applicationsNotOnTheBooks(grantRows, applicationRows).map(applicationToGrantRecord),
  ];
  const envelope = (programsRes.data ?? {}) as { programs?: unknown } | unknown[];
  const list = Array.isArray(envelope)
    ? envelope
    : Array.isArray((envelope as { programs?: unknown }).programs)
      ? ((envelope as { programs: unknown[] }).programs as unknown[])
      : [];
  const programNames: Record<string, string> = {};
  for (const p of list as Array<Record<string, unknown>>)
    if (p.id) programNames[String(p.id)] = String(p.name ?? p.program_name ?? '').trim();
  return { grants, programNames };
}

export async function prepareGrantPipeline(
  input: PrepareGrantPipelineInput,
): Promise<PreparedGrantPipeline> {
  const nonprofitId = typeof input.nonprofit.id === 'string' ? input.nonprofit.id : '';
  if (!nonprofitId) throw new Error('Choose an organization before preparing a pipeline report.');
  const { grants, programNames } = await readGrantsAndPrograms(nonprofitId);
  const letterhead = letterheadFrom(input.nonprofit);
  const { brand, issues } = await captureBrandForReport(input.nonprofit, letterhead);
  const artifactId = crypto.randomUUID();
  const { standards } = letterhead;
  const built = buildGrantPipelineSnapshot({
    artifactId,
    grants,
    programNames,
    brand,
    setup: {
      nonprofitId,
      organizationName: letterhead.displayName,
      actorId: input.actorId,
      asOf: input.asOf,
      recipient: 'Board of Directors',
      preparer: personLine(standards.preparer),
      reviewer: personLine(standards.reviewer),
      confirmedAt: new Date().toISOString(),
      currency: (input.currency || 'USD').toUpperCase(),
    },
  });
  if (!built.doc) throw new Error(built.issues.join(' '));
  const { makeCreateRequest, saveReport } = await loadReportRequests();
  const saved = await saveReport(makeCreateRequest(built.doc, crypto.randomUUID()));
  return { saved, issues: [...new Set([...issues, ...built.issues])] };
}
