/**
 * Governed `org_identity_compliance_stage` handler (`LAW-02`, `BD-01`, `RC-06`).
 *
 * Records legal identity and corporate governance facts extracted from IRS
 * 501(c)(3) determination letters, Bylaws, or Form 990s into `public.org_assertions`
 * (`entityDomain: 'identity'` or `'governance'`) with mandatory quote and location
 * provenance, and updates safe matching columns on `public.nonprofits` where RLS permits.
 *
 * Runs client-side only after human approval; fail-closed on assertion writes.
 * No `any`, no dashes in prose.
 */

import api from '@api/client';
import { orgAssertionsApi, type OrgRecordEntityDomain } from '../../../orgAssertions';
import type { AssistantActionHandler, AssistantActionResult } from '../../../assistantActionsTypes';

const MONTH_NAMES: Readonly<Record<string, number>> = {
  january: 1,
  jan: 1,
  february: 2,
  feb: 2,
  march: 3,
  mar: 3,
  april: 4,
  apr: 4,
  may: 5,
  june: 6,
  jun: 6,
  july: 7,
  jul: 7,
  august: 8,
  aug: 8,
  september: 9,
  sep: 9,
  sept: 9,
  october: 10,
  oct: 10,
  november: 11,
  nov: 11,
  december: 12,
  dec: 12,
};

function fail(message: string): AssistantActionResult {
  return { success: false, data: null, message };
}

function cleanString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function errorReason(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  if (err && typeof err === 'object' && 'message' in err) {
    const msg = (err as { message?: unknown }).message;
    if (typeof msg === 'string' && msg.trim()) return msg.trim();
  }
  return fallback;
}

function normalizeEin(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  if (digits.length !== 9) return null;
  return `${digits.slice(0, 2)}-${digits.slice(2)}`;
}

function deriveFiscalYearStartMonth(fiscalYearEnd: string): number | null {
  const trimmed = fiscalYearEnd.trim().toLowerCase();
  const isoLike = /^(?:(\d{4})-)?(\d{1,2})[-/](\d{1,2})$/.exec(trimmed);
  if (isoLike) {
    const endMonth = Number(isoLike[2]);
    if (endMonth >= 1 && endMonth <= 12) return (endMonth % 12) + 1;
  }
  for (const [word, monthNum] of Object.entries(MONTH_NAMES)) {
    if (trimmed.startsWith(word)) return (monthNum % 12) + 1;
  }
  return null;
}

interface BoundedIntResult {
  ok: boolean;
  value: number | null;
  errorMessage?: string;
}

function readOptionalBoundedInt(
  payload: Record<string, unknown>,
  key: string,
  min: number,
  max: number,
): BoundedIntResult {
  const raw = payload[key];
  if (raw === undefined || raw === null || raw === '') return { ok: true, value: null };
  const n = typeof raw === 'string' ? Number(raw) : raw;
  if (typeof n !== 'number' || !Number.isInteger(n) || n < min || n > max) {
    return {
      ok: false,
      value: null,
      errorMessage: `${key} must be an integer between ${min} and ${max}.`,
    };
  }
  return { ok: true, value: n };
}

interface StagedFactEntry {
  domain: OrgRecordEntityDomain;
  fieldKey: string;
  scalar: string;
}

export const orgIdentityComplianceStage: AssistantActionHandler = async (payload, nonprofitId) => {
  const orgId = cleanString(nonprofitId);
  if (!orgId) return fail('An active organization is required.');

  const evidenceQuote = cleanString(payload.evidence_quote);
  if (!evidenceQuote) {
    return fail('evidence_quote is required so legal and governance facts carry provenance.');
  }
  const sourceLocation = cleanString(payload.source_location);
  if (!sourceLocation) {
    return fail('source_location is required (for example, page or Bylaws article).');
  }
  const workspaceFileId = cleanString(payload.workspace_file_id);

  const rawEin = cleanString(payload.ein);
  const ein = rawEin ? normalizeEin(rawEin) : null;
  if (rawEin && !ein) {
    return fail('ein must be a valid 9-digit federal Employer Identification Number (XX-XXXXXXX).');
  }

  const legalName = cleanString(payload.legal_name);
  const fiscalYearEnd = cleanString(payload.fiscal_year_end);
  const taxExemptSubsection = cleanString(payload.tax_exempt_subsection);
  const quorumRule = cleanString(payload.quorum_rule);

  const rulingParsed = readOptionalBoundedInt(payload, 'ruling_year', 1900, 2100);
  if (!rulingParsed.ok) return fail(rulingParsed.errorMessage ?? 'Invalid ruling_year.');
  const minParsed = readOptionalBoundedInt(payload, 'board_size_min', 1, 200);
  if (!minParsed.ok) return fail(minParsed.errorMessage ?? 'Invalid board_size_min.');
  const maxParsed = readOptionalBoundedInt(payload, 'board_size_max', 1, 200);
  if (!maxParsed.ok) return fail(maxParsed.errorMessage ?? 'Invalid board_size_max.');

  if (minParsed.value !== null && maxParsed.value !== null && maxParsed.value < minParsed.value) {
    return fail('board_size_max cannot be smaller than board_size_min.');
  }

  const entries: StagedFactEntry[] = [];
  if (ein) entries.push({ domain: 'identity', fieldKey: 'ein', scalar: ein });
  if (legalName) entries.push({ domain: 'identity', fieldKey: 'legal_name', scalar: legalName });
  if (fiscalYearEnd) {
    entries.push({ domain: 'identity', fieldKey: 'fiscal_year_end', scalar: fiscalYearEnd });
  }
  if (taxExemptSubsection) {
    entries.push({
      domain: 'identity',
      fieldKey: 'tax_exempt_subsection',
      scalar: taxExemptSubsection,
    });
  }
  if (rulingParsed.value !== null) {
    entries.push({
      domain: 'identity',
      fieldKey: 'ruling_year',
      scalar: String(rulingParsed.value),
    });
  }
  if (quorumRule) {
    entries.push({ domain: 'governance', fieldKey: 'quorum_rule', scalar: quorumRule });
  }
  if (minParsed.value !== null) {
    entries.push({
      domain: 'governance',
      fieldKey: 'board_size_min',
      scalar: String(minParsed.value),
    });
  }
  if (maxParsed.value !== null) {
    entries.push({
      domain: 'governance',
      fieldKey: 'board_size_max',
      scalar: String(maxParsed.value),
    });
  }

  if (entries.length === 0) {
    return fail('Provide at least one legal identity or governance fact to record.');
  }

  const recordedIds: string[] = [];
  for (const entry of entries) {
    const res = await orgAssertionsApi.recordFact({
      nonprofitId: orgId,
      entityDomain: entry.domain,
      fieldKey: entry.fieldKey,
      valueScalar: entry.scalar,
      valueStructured: {
        value: entry.scalar,
        workspace_file_id: workspaceFileId,
        evidence_quote: evidenceQuote,
        source_location: sourceLocation,
      },
      sourceRecordId: workspaceFileId,
      supersessionReason: 'subsequent_filing',
    });
    if (res.error || !res.data) {
      return fail(
        `Could not record ${entry.fieldKey}: ${errorReason(res.error, 'assertion refused')}.`,
      );
    }
    recordedIds.push(res.data.id);
  }

  const nonprofitPatch: Record<string, unknown> = {};
  if (ein) nonprofitPatch.ein = ein;
  if (legalName) nonprofitPatch.name = legalName;
  if (taxExemptSubsection) nonprofitPatch.irs_subsection = taxExemptSubsection;
  if (fiscalYearEnd) {
    const startMonth = deriveFiscalYearStartMonth(fiscalYearEnd);
    if (startMonth !== null) nonprofitPatch.fiscal_year_start_month = startMonth;
  }

  let nonprofitsUpdated = false;
  if (Object.keys(nonprofitPatch).length > 0) {
    const upd = await api.update('nonprofits', orgId, nonprofitPatch);
    nonprofitsUpdated = !upd.error && Boolean(upd.data);
  }

  const fieldSummary = entries.map((e) => e.fieldKey).join(', ');
  const profileNote =
    Object.keys(nonprofitPatch).length === 0
      ? ''
      : nonprofitsUpdated
        ? ' Matching organization profile columns were updated.'
        : ' Canonical assertions are saved; profile columns await an organization owner or admin.';

  return {
    success: true,
    data: {
      assertionIds: recordedIds,
      fieldsRecorded: entries.map((e) => e.fieldKey),
      nonprofitsUpdated,
    },
    message: `Recorded **${entries.length}** legal and governance fact${entries.length === 1 ? '' : 's'} (${fieldSummary}) from ${sourceLocation}.${profileNote}`,
  };
};
