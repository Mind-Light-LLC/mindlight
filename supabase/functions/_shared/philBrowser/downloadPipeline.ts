/**
 * Safe 4-stage browser download pipeline contract (Cell 4). Edge / Deno.
 *
 * Stage 1: Browser download -> Quarantine S3 (SSE-KMS, file type/size caps, safe ZIP caps).
 * Stage 2: Zero-egress `philSandboxWorker` deterministic parse (`parse_quarantined_download`).
 * Stage 3: Immediate PDF archive to org Document Vault (URL + SHA-256 provenance)
 *          + staged DB records (committed ONLY on explicit 1-click human approval).
 * Stage 4: Chained `phil_jobs` deliverable trigger (e.g. draft Grant Workspace / LOI outline).
 *
 * Pure contracts + dependency-injected orchestration. Zero `any`, zero em dashes.
 */

import { httpsHost } from './guards.ts';

export const ALLOWED_DOWNLOAD_KINDS = ['pdf', 'csv', 'zip'] as const;
export type QuarantineFileKind = (typeof ALLOWED_DOWNLOAD_KINDS)[number];
export const MAX_QUARANTINE_BYTES = 384 * 1024;
export const MAX_ZIP_UNPACK_ENTRIES = 25;
export const MAX_ZIP_UNPACK_BYTES = 2 * 1024 * 1024;
export const BROWSER_DOWNLOAD_INTAKE_KIND = 'browser_download_intake' as const;

const SHA256_HEX = /^[0-9a-f]{64}$/i;

export type DeliverableKind = 'draft_grant_workspace' | 'draft_loi_outline' | 'donor_import_review';

export interface QuarantinedDownloadDescriptor {
  nonprofitId: string;
  jobId: string;
  sessionId: string;
  portalKey: string;
  sourceUrl: string;
  fileName: string;
  fileKind: QuarantineFileKind;
  byteLength: number;
  sha256: string;
  quarantineBucket: string;
  quarantineKey: string;
  sseAlgorithm: string;
  kmsKeyId: string;
  observedAt: string;
  requestedDeliverable: DeliverableKind | null;
}

export type QuarantineValidationResult =
  | { ok: true; descriptor: QuarantinedDownloadDescriptor }
  | { ok: false; code: string; detail: string };

/** Stage 1: validate SSE-KMS, org-scoped S3 prefix, file type/size, SHA-256, and HTTPS URL. */
export function validateQuarantineDescriptor(
  input: QuarantinedDownloadDescriptor,
): QuarantineValidationResult {
  if (!input.nonprofitId.trim() || !input.jobId.trim() || !input.sessionId.trim()) {
    return {
      ok: false,
      code: 'missing_scope_ids',
      detail: 'nonprofitId, jobId, and sessionId are required',
    };
  }
  if (!httpsHost(input.sourceUrl)) {
    return { ok: false, code: 'invalid_source_url', detail: 'sourceUrl must be a plain https URL' };
  }
  if (input.sseAlgorithm !== 'aws:kms' || input.kmsKeyId.trim().length === 0) {
    return {
      ok: false,
      code: 'sse_kms_required',
      detail: 'Quarantine S3 object must use SSE-KMS with a KMS key',
    };
  }
  const expectedPrefix = `quarantine/${input.nonprofitId}/`;
  if (
    !input.quarantineBucket.trim() ||
    !input.quarantineKey.startsWith(expectedPrefix) ||
    input.quarantineKey.includes('..') ||
    input.quarantineKey.includes('\0')
  ) {
    return {
      ok: false,
      code: 'invalid_quarantine_key',
      detail: `quarantineKey must be under ${expectedPrefix}`,
    };
  }
  if (!ALLOWED_DOWNLOAD_KINDS.includes(input.fileKind)) {
    return {
      ok: false,
      code: 'unsupported_file_kind',
      detail: 'Allowed file kinds: pdf, csv, zip',
    };
  }
  if (
    !Number.isSafeInteger(input.byteLength) ||
    input.byteLength <= 0 ||
    input.byteLength > MAX_QUARANTINE_BYTES
  ) {
    return {
      ok: false,
      code: 'file_size_cap_exceeded',
      detail: `byteLength must be <= ${MAX_QUARANTINE_BYTES}`,
    };
  }
  if (!SHA256_HEX.test(input.sha256)) {
    return { ok: false, code: 'invalid_sha256', detail: 'sha256 must be a 64-char hex digest' };
  }
  return { ok: true, descriptor: { ...input, sha256: input.sha256.toLowerCase() } };
}

export interface SandboxPdfResult {
  kind: 'pdf';
  fileName: string;
  byteLength: number;
  rawSha256: string;
  outputSha256: string;
  pdfVersion: string;
  pageCount: number;
  extractedText: string;
  extractedCharCount: number;
  signals: { dollarAmounts: string[]; dates: string[]; einReferences: string[] };
}

export interface SandboxCsvResult {
  kind: 'csv';
  fileName: string;
  byteLength: number;
  rawSha256: string;
  outputSha256: string;
  headers: string[];
  summary: {
    totalRows: number;
    cleanRows: number;
    malformedRows: number;
    duplicateRows: number;
    issueCount: number;
    amountTotalsCents: Record<string, number>;
  };
  rows: Array<{ status: string; values: Record<string, string>; rowSha256: string }>;
  normalizedCsv: string;
}

export interface SandboxZipResult {
  kind: 'zip';
  fileName: string;
  byteLength: number;
  rawSha256: string;
  outputSha256: string;
  entryCount: number;
  totalUncompressedBytes: number;
  entries: Array<SandboxPdfResult | SandboxCsvResult>;
  skippedEntries: Array<{ fileName: string; byteLength: number; reason: string }>;
}

export type SandboxParseResult = SandboxPdfResult | SandboxCsvResult | SandboxZipResult;

export interface SandboxParseResponse {
  ok: true;
  operation: 'parse_quarantined_download';
  requiresHumanConfirmation: true;
  inputSha256: string;
  outputSha256: string;
  result: SandboxParseResult;
}

export interface SandboxParseRequest {
  operation: 'parse_quarantined_download';
  fileName: string;
  fileKind: QuarantineFileKind;
  contentBase64: string;
  expectedSha256: string;
}

/** Stage 2: build the zero-egress `philSandboxWorker` parse payload. */
export function buildSandboxParseRequest(
  descriptor: QuarantinedDownloadDescriptor,
  contentBase64: string,
): SandboxParseRequest {
  return {
    operation: 'parse_quarantined_download',
    fileName: descriptor.fileName,
    fileKind: descriptor.fileKind,
    contentBase64,
    expectedSha256: descriptor.sha256,
  };
}

export interface VaultArchiveRecord {
  nonprofit_id: string;
  title: string;
  source_system: 'phil_browser_download';
  source_url: string;
  sha256: string;
  mime_type: 'application/pdf';
  byte_length: number;
  quarantine_bucket: string;
  quarantine_key: string;
  extracted_text: string;
  metadata: Record<string, unknown>;
  observed_at: string;
}

export interface StagedRecordCandidate {
  recordType: 'grant_opportunity' | 'grant_attachment' | 'tabular_import_row';
  sourceFileName: string;
  sourceUrl: string;
  rawSha256: string;
  rowSha256: string | null;
  fields: Record<string, unknown>;
}

export interface StagedDownloadBatch {
  batchId: string;
  nonprofitId: string;
  jobId: string;
  portalKey: string;
  sourceUrl: string;
  inputSha256: string;
  outputSha256: string;
  status: 'staged_pending_approval';
  requiresHumanApproval: true;
  vaultDocumentIds: string[];
  records: StagedRecordCandidate[];
}

export interface HumanCommitApproval {
  nonprofitId: string;
  workItemId: string;
  approvedBy: string;
  confirmedAt: string;
}

export interface ChainedDeliverableJob {
  nonprofit_id: string;
  user_id: string;
  job_type: 'agent_task';
  dedupe_key: string;
  payload: {
    deliverable_kind: DeliverableKind;
    source_job_id: string;
    portal_key: string;
    source_url: string;
    input_sha256: string;
    vault_document_ids: string[];
    staged_work_item_id: string;
  };
}

function collectLeafItems(parsed: SandboxParseResult): {
  pdfs: SandboxPdfResult[];
  csvs: SandboxCsvResult[];
} {
  if (parsed.kind === 'pdf') return { pdfs: [parsed], csvs: [] };
  if (parsed.kind === 'csv') return { pdfs: [], csvs: [parsed] };
  const pdfs: SandboxPdfResult[] = [];
  const csvs: SandboxCsvResult[] = [];
  for (const entry of parsed.entries) {
    if (entry.kind === 'pdf') pdfs.push(entry);
    else if (entry.kind === 'csv') csvs.push(entry);
  }
  return { pdfs, csvs };
}

/** Stage 3a: immediate Document Vault archive payloads for PDFs with URL + SHA-256 provenance. */
export function buildVaultArchiveRecords(
  descriptor: QuarantinedDownloadDescriptor,
  parsed: SandboxParseResult,
): VaultArchiveRecord[] {
  return collectLeafItems(parsed).pdfs.map((pdf) => ({
    nonprofit_id: descriptor.nonprofitId,
    title: pdf.fileName,
    source_system: 'phil_browser_download',
    source_url: descriptor.sourceUrl,
    sha256: pdf.rawSha256,
    mime_type: 'application/pdf',
    byte_length: pdf.byteLength,
    quarantine_bucket: descriptor.quarantineBucket,
    quarantine_key: descriptor.quarantineKey,
    extracted_text: pdf.extractedText,
    metadata: {
      job_id: descriptor.jobId,
      session_id: descriptor.sessionId,
      portal_key: descriptor.portalKey,
      pdf_version: pdf.pdfVersion,
      page_count: pdf.pageCount,
      signals: pdf.signals,
      archive_sha256: descriptor.sha256,
    },
    observed_at: descriptor.observedAt,
  }));
}

/** Stage 3b: staged DB candidates that cannot commit until 1-click human approval. */
export function buildStagedDownloadBatch(input: {
  batchId: string;
  descriptor: QuarantinedDownloadDescriptor;
  sandboxResponse: SandboxParseResponse;
  vaultDocumentIds: string[];
}): StagedDownloadBatch {
  const { pdfs, csvs } = collectLeafItems(input.sandboxResponse.result);
  const records: StagedRecordCandidate[] = [];
  for (const pdf of pdfs) {
    records.push({
      recordType: 'grant_opportunity',
      sourceFileName: pdf.fileName,
      sourceUrl: input.descriptor.sourceUrl,
      rawSha256: pdf.rawSha256,
      rowSha256: null,
      fields: {
        title: pdf.fileName,
        dollarAmounts: pdf.signals.dollarAmounts,
        dates: pdf.signals.dates,
        einReferences: pdf.signals.einReferences,
        pageCount: pdf.pageCount,
      },
    });
  }
  for (const csv of csvs) {
    for (const row of csv.rows.slice(0, 500)) {
      if (row.status !== 'clean') continue;
      records.push({
        recordType: 'tabular_import_row',
        sourceFileName: csv.fileName,
        sourceUrl: input.descriptor.sourceUrl,
        rawSha256: csv.rawSha256,
        rowSha256: row.rowSha256,
        fields: row.values,
      });
    }
  }
  return {
    batchId: input.batchId,
    nonprofitId: input.descriptor.nonprofitId,
    jobId: input.descriptor.jobId,
    portalKey: input.descriptor.portalKey,
    sourceUrl: input.descriptor.sourceUrl,
    inputSha256: input.sandboxResponse.inputSha256,
    outputSha256: input.sandboxResponse.outputSha256,
    status: 'staged_pending_approval',
    requiresHumanApproval: true,
    vaultDocumentIds: [...input.vaultDocumentIds],
    records,
  };
}

/** Stage 3c: enforce explicit 1-click human approval before committing staged records. */
export async function commitStagedDownloadBatch(
  batch: StagedDownloadBatch,
  approval: HumanCommitApproval | null,
  committer: (batch: StagedDownloadBatch, approval: HumanCommitApproval) => Promise<number>,
): Promise<{ ok: true; committedCount: number } | { ok: false; code: string }> {
  if (!approval) return { ok: false, code: 'human_approval_required' };
  if (approval.nonprofitId !== batch.nonprofitId)
    return { ok: false, code: 'approval_org_mismatch' };
  if (!approval.workItemId.trim() || !approval.approvedBy.trim() || !approval.confirmedAt.trim()) {
    return { ok: false, code: 'incomplete_human_approval' };
  }
  if (!SHA256_HEX.test(batch.inputSha256)) return { ok: false, code: 'missing_provenance_sha256' };
  return { ok: true, committedCount: await committer(batch, approval) };
}

/** Stage 4: chained `phil_jobs` deliverable trigger with idempotent dedupe key. */
export function buildChainedDeliverableJob(input: {
  descriptor: QuarantinedDownloadDescriptor;
  userId: string;
  vaultDocumentIds: string[];
  stagedWorkItemId: string;
}): ChainedDeliverableJob | null {
  const kind = input.descriptor.requestedDeliverable;
  if (!kind) return null;
  return {
    nonprofit_id: input.descriptor.nonprofitId,
    user_id: input.userId,
    job_type: 'agent_task',
    dedupe_key: `phil_browser_deliverable:${input.descriptor.nonprofitId}:${kind}:${input.descriptor.sha256}`,
    payload: {
      deliverable_kind: kind,
      source_job_id: input.descriptor.jobId,
      portal_key: input.descriptor.portalKey,
      source_url: input.descriptor.sourceUrl,
      input_sha256: input.descriptor.sha256,
      vault_document_ids: [...input.vaultDocumentIds],
      staged_work_item_id: input.stagedWorkItemId,
    },
  };
}

export interface DownloadPipelineDeps {
  readQuarantinedBase64(bucket: string, key: string): Promise<string>;
  invokeSandbox(request: SandboxParseRequest): Promise<SandboxParseResponse>;
  archivePdfToVault(record: VaultArchiveRecord): Promise<string>;
  stageRecordsForApproval(batch: StagedDownloadBatch): Promise<string>;
  enqueueDeliverableJob(job: ChainedDeliverableJob): Promise<string>;
}

export interface DownloadPipelineResult {
  ok: true;
  vaultDocumentIds: string[];
  stagedWorkItemId: string;
  stagedRecordCount: number;
  chainedJobId: string | null;
  inputSha256: string;
  outputSha256: string;
}

/** Execute all 4 stages end-to-end with strict validation and provenance. */
export async function runDownloadPipeline(
  deps: DownloadPipelineDeps,
  input: { descriptor: QuarantinedDownloadDescriptor; userId: string; batchId: string },
): Promise<DownloadPipelineResult | { ok: false; code: string; detail: string }> {
  const check = validateQuarantineDescriptor(input.descriptor);
  if (!check.ok) return check;
  const descriptor = check.descriptor;
  const contentBase64 = await deps.readQuarantinedBase64(
    descriptor.quarantineBucket,
    descriptor.quarantineKey,
  );
  const sandboxRes = await deps.invokeSandbox(buildSandboxParseRequest(descriptor, contentBase64));
  if (!sandboxRes.ok || sandboxRes.requiresHumanConfirmation !== true) {
    return {
      ok: false,
      code: 'sandbox_confirmation_missing',
      detail: 'Sandbox output must require human confirmation',
    };
  }
  if (sandboxRes.inputSha256.toLowerCase() !== descriptor.sha256) {
    return { ok: false, code: 'sandbox_sha256_mismatch', detail: 'Sandbox inputSha256 mismatch' };
  }
  const vaultDocumentIds: string[] = [];
  for (const record of buildVaultArchiveRecords(descriptor, sandboxRes.result)) {
    vaultDocumentIds.push(await deps.archivePdfToVault(record));
  }
  const stagedBatch = buildStagedDownloadBatch({
    batchId: input.batchId,
    descriptor,
    sandboxResponse: sandboxRes,
    vaultDocumentIds,
  });
  const stagedWorkItemId = await deps.stageRecordsForApproval(stagedBatch);
  const chainedJob = buildChainedDeliverableJob({
    descriptor,
    userId: input.userId,
    vaultDocumentIds,
    stagedWorkItemId,
  });
  const chainedJobId = chainedJob ? await deps.enqueueDeliverableJob(chainedJob) : null;
  return {
    ok: true,
    vaultDocumentIds,
    stagedWorkItemId,
    stagedRecordCount: stagedBatch.records.length,
    chainedJobId,
    inputSha256: sandboxRes.inputSha256,
    outputSha256: sandboxRes.outputSha256,
  };
}
