/** Shared evidence/trace types for Phil policy and research backends (no policy imports). */

export type PhilSourceClass =
  'official' | 'verified_internal' | 'grant_history' | 'structured_public' | 'grounded_fallback';

export interface PhilEvidenceCitation {
  id: string;
  label: string;
  url: string | null;
  fileKind: string;
  sourceClass: PhilSourceClass;
  freshness: string | null;
}

export interface PhilEvidenceTrace {
  toolId: string;
  query: string | null;
  sourceClass: PhilSourceClass;
  authorityRank: number;
  confidence: number;
  reason: string;
  citationsFound: number;
}
