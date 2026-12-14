/**
 * Shared types for the grant intake pipeline.
 *
 * IntakeSourceAdapter is the extension seam: Wave 1 ships the PDF adapter.
 * Wave 6 adds audio/video adapters by implementing this interface.
 * No Wave 1 code may accept a raw File without going through this shape.
 */

// ── Source adapter (Wave 6 extensibility seam) ───────────────────────────────

/** Normalises an input medium (PDF, audio, video, paste) to plain text. */
export interface IntakeSourceAdapter {
  /** Identifies the input medium. Drives UI labels in GrantIntakeFeed. */
  source: 'pdf' | 'audio' | 'video' | 'paste';
  /** Extracts plain text from the medium. Throws on unsupported type or empty result. */
  extractText(input: File | string): Promise<string>;
}

// ── NOFO extract response shapes ─────────────────────────────────────────────

/**
 * How much of the uploaded document the extractor actually read. Mirrors
 * `NofoExtractCoverage` in `supabase/functions/_shared/nofoChunkedExtract.ts`
 * (duplicated on purpose: Edge and src are separate runtimes).
 */
export interface NofoExtractCoverage {
  totalChars: number;
  charsRead: number;
  chunkCount: number;
  chunksFailed: number;
  complete: boolean;
}

/**
 * The extractor's read of a notice: may this organization apply, what did the
 * funder state, and what has to be attached by when.
 *
 * Moved here 2026-08-25 from `components/EligibilityNofoPanel`. It was declared
 * beside a rendering component while six modules imported only the type, so the
 * shape of the intake contract lived in a UI file and outlived the component
 * that owned it. The panel itself is gone (its one caller, the duplicate verdict
 * modal, was removed); the contract stays.
 */
export type NofoEligibilitySnapshot = {
  isEligible: boolean;
  warnings: string[];
  summary?: string;
  eligibility_criteria?: string[];
  deadlines?: string[];
  required_documents?: string[];
};

/**
 * What the Grants tab shows after a NOFO lands: the document itself plus a
 * count of everything pulled out of it. One upload, one card.
 */
export interface UploadedNofoDocument {
  fileName: string;
  sizeBytes: number;
  pageCount: number;
  charCount: number;
  /** ISO timestamp of when the upload finished. */
  uploadedAt: string;
  applicationId: string;
  grantTitle: string;
  /** Application deadline the extractor found, ISO date, when present. */
  deadline: string | null;
  /** Null when the response predates coverage reporting (older deployed edge fn). */
  coverage: NofoExtractCoverage | null;
  extracted: {
    requirements: number;
    requiredDocuments: number;
    hiddenRequirements: number;
    narrativePrompts: number;
    financialPrompts: number;
    funderQuestions: number;
    milestones: number;
    eligibilityCriteria: number;
    eligibilityWarnings: number;
  };
  /** Present when intake saved but the eligibility check produced no verdict. */
  eligibilityError: string | null;
  isEligible: boolean | null;
}

// ── Step tracker types ────────────────────────────────────────────────────────

export type IntakeStatus = 'idle' | 'uploading' | 'parsing' | 'writing' | 'done' | 'error';
