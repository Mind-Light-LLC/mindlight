/**
 * The HMIS export envelope: read `Export.csv`, decide whether to accept the
 * export at all, and say plainly why not.
 *
 * Source: HUD, "HMIS CSV Format Specifications", Version 1.0, October 2025.
 * `Export.csv` "is always required" and carries "one and only one record".
 *
 * ── Why this is the first thing built, before any parsing of client rows ─────
 *
 * `HashStatus` is in this file, and it decides whether the export next to it
 * contains real names and real Social Security Numbers. An importer that reads
 * `Client.csv` before reading this one has already loaded PII it may have had
 * no business receiving. The envelope is therefore a gate, not a header.
 *
 * The refusal that matters: an UNHASHED export accompanied by client-level
 * files is rejected by default. HMIS client data is HUD-regulated, the agency
 * remains its system of record, and our own connector custody model puts this
 * whole tier in `mirrored` rather than `adopted`. Accepting identified client
 * rows by default would make us a second, unaccountable copy of a population's
 * homelessness records. HUD's own RHY rules already require SHA-256 for federal
 * exchange, so requiring a hashed export is the sector's normal posture rather
 * than an unusual demand.
 *
 * `allowUnhashed` exists because a single agency exporting its OWN data to its
 * OWN workspace is a legitimate case. It is a deliberate, named argument rather
 * than a default, so accepting PII is always something someone chose.
 */

import { CLIENT_LEVEL_FILES } from './manifest.ts';

/** List 1.9. Which kind of database produced this export. */
export const SOURCE_TYPE = {
  1: 'continuum_hmis',
  2: 'agency_specific',
  3: 'data_warehouse',
  4: 'other',
} as const;

/** List 1.2. What the receiver is meant to do with the rows. */
export const EXPORT_DIRECTIVE = {
  1: 'delta_refresh',
  2: 'full_refresh',
  3: 'other',
} as const;

/** List 1.5. Whether the four identity fields in Client.csv are hashed. */
export const HASH_STATUS = {
  1: 'unhashed',
  2: 'sha1_rhy',
  3: 'hashed_other',
  4: 'sha256',
} as const;

export type SourceType = (typeof SOURCE_TYPE)[keyof typeof SOURCE_TYPE];
export type ExportDirective = (typeof EXPORT_DIRECTIVE)[keyof typeof EXPORT_DIRECTIVE];
export type HashStatus = (typeof HASH_STATUS)[keyof typeof HASH_STATUS];

export interface HmisEnvelope {
  exportId: string;
  sourceType: SourceType;
  /** HUD CoC codes, e.g. ['CA-600']. Empty when the source is not a CoC HMIS. */
  cocCodes: string[];
  sourceName: string | null;
  softwareName: string;
  softwareVersion: string | null;
  /** As written, e.g. "2026 v1.0". Null when the exporter omitted it. */
  csvVersion: string | null;
  /** The four-digit fiscal year parsed out of csvVersion, when present. */
  csvFiscalYear: number | null;
  exportDate: string;
  exportStartDate: string;
  exportEndDate: string;
  directive: ExportDirective;
  hashStatus: HashStatus;
  implementationId: string | null;
}

export interface EnvelopeVerdict {
  accepted: boolean;
  envelope: HmisEnvelope | null;
  /** Why the export was refused. Empty when accepted. */
  refusals: string[];
  /** Accepted, but worth surfacing to an operator. */
  warnings: string[];
}

export interface EnvelopeOptions {
  /** Client-level filenames present alongside Export.csv. */
  filesPresent?: readonly string[];
  /**
   * Accept an unhashed client-level export. Never defaulted on. Set only when
   * the agency is importing its own data into its own workspace and someone has
   * said so.
   */
  allowUnhashed?: boolean;
  /** The fiscal year this reader understands. Older exports warn, not refuse. */
  supportedFiscalYear?: number;
}

const COC_CODE_RE = /^[a-zA-Z]{2}-[0-9]{3}$/;
const CSV_VERSION_RE = /^(\d{4})\s+v[\d.]+$/;

const text = (v: unknown): string | null => {
  if (typeof v !== 'string') return null;
  const t = v.trim();
  return t === '' ? null : t;
};

const isDate = (v: string | null): boolean => v !== null && !Number.isNaN(Date.parse(v));

/**
 * Read and judge an `Export.csv` that has already been parsed into rows.
 *
 * Takes rows rather than raw text so CSV parsing stays somebody else's problem
 * and every rule below is testable without a file.
 */
export function readExportEnvelope(
  rows: readonly Record<string, unknown>[],
  options: EnvelopeOptions = {},
): EnvelopeVerdict {
  const refusals: string[] = [];
  const warnings: string[] = [];

  // The spec is unambiguous that there is exactly one record. Two rows means we
  // cannot know which export we are being handed, and picking the first would
  // silently attribute rows to the wrong period.
  if (rows.length === 0) {
    return {
      accepted: false,
      envelope: null,
      refusals: ['Export.csv has no rows, and it is always required'],
      warnings,
    };
  }
  if (rows.length > 1) {
    return {
      accepted: false,
      envelope: null,
      refusals: [`Export.csv has ${rows.length} rows; the specification allows exactly one`],
      warnings,
    };
  }

  const row = rows[0];
  const exportId = text(row.ExportID);
  if (!exportId) refusals.push('ExportID is missing, so this export cannot be identified');

  const sourceTypeRaw = Number(row.SourceType);
  const sourceType = SOURCE_TYPE[sourceTypeRaw as keyof typeof SOURCE_TYPE] ?? null;
  if (!sourceType)
    refusals.push(`SourceType ${JSON.stringify(row.SourceType)} is not one of 1, 2, 3, 4`);

  const directiveRaw = Number(row.ExportDirective);
  const directive = EXPORT_DIRECTIVE[directiveRaw as keyof typeof EXPORT_DIRECTIVE] ?? null;
  if (!directive)
    refusals.push(`ExportDirective ${JSON.stringify(row.ExportDirective)} is not one of 1, 2, 3`);

  const hashRaw = Number(row.HashStatus);
  const hashStatus = HASH_STATUS[hashRaw as keyof typeof HASH_STATUS] ?? null;
  if (!hashStatus)
    refusals.push(`HashStatus ${JSON.stringify(row.HashStatus)} is not one of 1, 2, 3, 4`);

  // CoC codes. Required and format-checked only when the source IS a CoC HMIS;
  // an agency-specific database legitimately has none.
  const cocCodes: string[] = [];
  const sourceId = text(row.SourceID);
  if (sourceType === 'continuum_hmis') {
    if (!sourceId) {
      refusals.push('SourceType is a continuum-operated HMIS, so SourceID must carry its CoC code');
    } else {
      for (const code of sourceId
        .split(';')
        .map((c) => c.trim())
        .filter(Boolean)) {
        if (COC_CODE_RE.test(code)) cocCodes.push(code.toUpperCase());
        else
          refusals.push(`SourceID contains ${JSON.stringify(code)}, which is not a HUD CoC code`);
      }
    }
  }

  const exportDate = text(row.ExportDate);
  const startDate = text(row.ExportStartDate);
  const endDate = text(row.ExportEndDate);
  for (const [name, value] of [
    ['ExportDate', exportDate],
    ['ExportStartDate', startDate],
    ['ExportEndDate', endDate],
  ] as const) {
    if (!isDate(value)) refusals.push(`${name} is missing or unreadable as a date`);
  }
  if (isDate(startDate) && isDate(endDate) && Date.parse(endDate!) < Date.parse(startDate!)) {
    refusals.push('ExportEndDate is before ExportStartDate, so the reporting period is inverted');
  }

  const softwareName = text(row.SoftwareName);
  if (!softwareName)
    refusals.push('SoftwareName is missing, so the export cannot be attributed to a vendor');

  const csvVersion = text(row.CSVVersion);
  let csvFiscalYear: number | null = null;
  if (csvVersion) {
    const m = CSV_VERSION_RE.exec(csvVersion);
    if (m) csvFiscalYear = Number(m[1]);
    else
      warnings.push(
        `CSVVersion ${JSON.stringify(csvVersion)} is not in the "[year] v[version]" form`,
      );
  } else {
    warnings.push('CSVVersion is absent, so the data standards year has to be assumed');
  }

  const supported = options.supportedFiscalYear ?? 2026;
  if (csvFiscalYear !== null && csvFiscalYear < supported) {
    // A warning, not a refusal. HUD revises biennially and communities lag; an
    // older export is usually still readable, and refusing it would strand the
    // agencies least able to upgrade.
    warnings.push(
      `Export is FY${csvFiscalYear} and this reader targets FY${supported}; fields added since may be absent`,
    );
  }
  if (csvFiscalYear !== null && csvFiscalYear > supported) {
    warnings.push(
      `Export is FY${csvFiscalYear}, newer than the FY${supported} this reader was written against`,
    );
  }

  // ── The refusal this file exists for ──────────────────────────────────────
  const present = options.filesPresent ?? [];
  const clientFiles = present.filter((f) => CLIENT_LEVEL_FILES.includes(f));
  if (hashStatus === 'unhashed' && clientFiles.length > 0 && options.allowUnhashed !== true) {
    refusals.push(
      `HashStatus is unhashed and this export carries ${clientFiles.length} client-level file(s) ` +
        `(${clientFiles.join(', ')}), which means real names and Social Security Numbers. ` +
        'Request a SHA-256 export, or pass allowUnhashed when an agency is importing its own data.',
    );
  }
  if (hashStatus === 'sha1_rhy') {
    warnings.push(
      'HashStatus is SHA-1, which the specification marks a legacy methodology; RHY requires SHA-256',
    );
  }
  if (hashStatus === 'hashed_other' && clientFiles.length > 0) {
    warnings.push(
      'HashStatus is "other", so the hashing is whatever sender and receiver agreed; it is not verifiable here',
    );
  }

  if (refusals.length > 0) return { accepted: false, envelope: null, refusals, warnings };

  return {
    accepted: true,
    refusals: [],
    warnings,
    envelope: {
      exportId: exportId!,
      sourceType: sourceType!,
      cocCodes,
      sourceName: text(row.SourceName),
      softwareName: softwareName!,
      softwareVersion: text(row.SoftwareVersion),
      csvVersion,
      csvFiscalYear,
      exportDate: exportDate!,
      exportStartDate: startDate!,
      exportEndDate: endDate!,
      directive: directive!,
      hashStatus: hashStatus!,
      implementationId: text(row.ImplementationID),
    },
  };
}

/**
 * Whether this export replaces the receiver's prior data or adds to it.
 *
 * `other` is deliberately treated as NOT a full refresh. The spec defines it as
 * "records selected based upon parameters mutually agreed upon", which is
 * unknowable to us, and reading an unknown selection as authoritative would
 * delete rows it never intended to cover.
 */
export function replacesPriorData(envelope: HmisEnvelope): boolean {
  return envelope.directive === 'full_refresh';
}

const HMIS_PROVIDERS: ReadonlySet<string> = new Set([
  'hmis',
  'clarityhmis',
  'clarity_hmis',
  'hud_hmis',
  'bitfocus_clarity',
]);

const HMIS_CLIENT_HEADERS: ReadonlySet<string> = new Set([
  'PersonalID',
  'EnrollmentID',
  'FirstName',
  'LastName',
  'SSN',
  'DOB',
]);

export interface HmisIntakeEnvelopeInput {
  provider: string;
  headers: readonly string[];
  rows: readonly Record<string, unknown>[];
  fileName?: string | null;
  filesPresent?: readonly string[];
  exportEnvelopeRows?: readonly Record<string, unknown>[];
  allowUnhashed?: boolean;
}

/**
 * Enforce the HMIS `Export.csv` envelope gate in production CSV intake paths.
 *
 * Returns `null` for non-HMIS intakes. For any HMIS provider, `Export.csv`
 * upload, or HMIS client-level file (`CLIENT_LEVEL_FILES`), runs
 * `readExportEnvelope` and throws deterministically on `HashStatus=1` unhashed
 * PII or any malformed/missing envelope before rows are mapped or persisted.
 */
export function assertHmisIntakeEnvelopeAllowed(
  input: HmisIntakeEnvelopeInput,
): EnvelopeVerdict | null {
  const normalizedProvider = input.provider.trim().toLowerCase();
  const isHmisProvider = HMIS_PROVIDERS.has(normalizedProvider);
  const headerSet = new Set(input.headers.map((h) => h.trim()));
  const isExportCsv = headerSet.has('ExportID') && headerSet.has('HashStatus');
  const explicitFiles = (input.filesPresent ?? [])
    .filter((f): f is string => typeof f === 'string' && f.trim().length > 0)
    .map((f) => f.trim());
  const fileName =
    typeof input.fileName === 'string' && input.fileName.trim().length > 0
      ? input.fileName.trim()
      : null;
  const hasExplicitEnvelope = Array.isArray(input.exportEnvelopeRows);
  const hasClientFile =
    (fileName !== null && CLIENT_LEVEL_FILES.includes(fileName)) ||
    explicitFiles.some((f) => CLIENT_LEVEL_FILES.includes(f));

  if (!isHmisProvider && !hasExplicitEnvelope && !isExportCsv && !hasClientFile) {
    return null;
  }

  const filesPresent = new Set<string>(explicitFiles);
  if (fileName) filesPresent.add(fileName);
  const hasClientHeader = input.headers.some((h) => HMIS_CLIENT_HEADERS.has(h.trim()));
  const namesClientFile = [...filesPresent].some((f) => CLIENT_LEVEL_FILES.includes(f));
  if (!namesClientFile && (hasClientHeader || (isHmisProvider && !isExportCsv))) {
    filesPresent.add(
      headerSet.has('EnrollmentID') && !headerSet.has('SSN') && !headerSet.has('FirstName')
        ? 'Enrollment.csv'
        : 'Client.csv',
    );
  }

  const envelopeRows = hasExplicitEnvelope
    ? input.exportEnvelopeRows!
    : isExportCsv
      ? input.rows
      : [];

  const verdict = readExportEnvelope(envelopeRows, {
    filesPresent: [...filesPresent],
    allowUnhashed: input.allowUnhashed === true,
  });
  if (!verdict.accepted) {
    throw new Error(`HMIS export refused: ${verdict.refusals.join('; ')}`);
  }
  return verdict;
}
