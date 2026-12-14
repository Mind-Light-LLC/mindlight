/**
 * Builds the uploaded-document model the Grants tab renders after a NOFO lands.
 *
 * Pure and defensive on purpose: the `intake` block comes back from a deployed
 * Edge function that may be older than this bundle (edge deploys are manual), so
 * every new field is treated as optional and a missing coverage block reads as
 * "unknown" rather than as a false claim of a complete read.
 */
import type { NofoExtractCoverage, UploadedNofoDocument } from '../../types/intake';
import type { NofoEligibilitySnapshot } from '../../types/intake';

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function countAt(source: Record<string, unknown> | null, key: string): number {
  const value = source?.[key];
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

function readCoverage(intake: Record<string, unknown> | null): NofoExtractCoverage | null {
  const raw = asRecord(intake?.coverage);
  if (!raw) return null;
  const numeric = (key: string): number =>
    typeof raw[key] === 'number' && Number.isFinite(raw[key] as number) ? (raw[key] as number) : 0;
  return {
    totalChars: numeric('totalChars'),
    charsRead: numeric('charsRead'),
    chunkCount: numeric('chunkCount'),
    chunksFailed: numeric('chunksFailed'),
    complete: raw.complete === true,
  };
}

export interface BuildUploadedNofoDocumentInput {
  file: Pick<File, 'name' | 'size'>;
  pageCount: number;
  charCount: number;
  applicationId: string;
  grantTitle: string;
  /** Raw parse-rfp-intake response body. */
  parseResult: Record<string, unknown>;
  milestoneCount: number;
  eligibility: NofoEligibilitySnapshot | null;
  eligibilityError: string | null;
  uploadedAt: string;
}

export function buildUploadedNofoDocument(
  input: BuildUploadedNofoDocumentInput,
): UploadedNofoDocument {
  const intake = asRecord(input.parseResult.intake);
  const grant = asRecord(input.parseResult.grant);

  const deadlineFromIntake = typeof intake?.deadline === 'string' ? intake.deadline : null;
  const deadlineFromGrant = typeof grant?.deadline === 'string' ? grant.deadline : null;

  return {
    fileName: input.file.name,
    sizeBytes: input.file.size,
    pageCount: input.pageCount,
    charCount: input.charCount,
    uploadedAt: input.uploadedAt,
    applicationId: input.applicationId,
    grantTitle: input.grantTitle,
    deadline: deadlineFromIntake || deadlineFromGrant,
    coverage: readCoverage(intake),
    extracted: {
      requirements: countAt(intake, 'keyRequirementCount'),
      requiredDocuments: countAt(intake, 'requiredDocumentCount'),
      hiddenRequirements: countAt(intake, 'hiddenRequirementCount'),
      narrativePrompts: countAt(intake, 'narrativePromptCount'),
      financialPrompts: countAt(intake, 'financialPromptCount'),
      funderQuestions: countAt(intake, 'meetingQuestionsCount'),
      milestones: Math.max(0, Math.floor(input.milestoneCount)),
      eligibilityCriteria: input.eligibility?.eligibility_criteria?.length ?? 0,
      eligibilityWarnings: input.eligibility?.warnings?.length ?? 0,
    },
    eligibilityError: input.eligibilityError,
    isEligible: input.eligibility ? input.eligibility.isEligible : null,
  };
}

/**
 * One honest sentence about how much of the document was read. Returns null when
 * the whole document was read, so the card only speaks up when it has to.
 */
export function describeCoverageGap(document: UploadedNofoDocument): string | null {
  const { coverage } = document;
  if (!coverage) {
    return 'We could not confirm how much of this document was read. Open the workspace and spot-check the requirements against the PDF.';
  }
  if (coverage.complete) return null;

  if (coverage.chunksFailed > 0) {
    const of = coverage.chunkCount > 0 ? ` of ${coverage.chunkCount}` : '';
    return `${coverage.chunksFailed} section${coverage.chunksFailed === 1 ? '' : 's'}${of} could not be read. Re-upload to try again, or check those pages by hand.`;
  }

  const percent =
    coverage.totalChars > 0
      ? Math.max(1, Math.round((coverage.charsRead / coverage.totalChars) * 100))
      : 0;
  return `Read about ${percent}% of this document. Anything past that point is not reflected in the requirements below.`;
}
