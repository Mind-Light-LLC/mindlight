/**
 * @module features/artifacts
 *
 * Artifacts: the document spine. An artifact is a ProseMirror document tree with
 * citation marks, so provenance is attached to ranges of text and survives the
 * human editing that follows generation.
 *
 * Import ONLY via this barrel (`@features/artifacts`). Data access is the
 * `orgArtifactsApi` domain behind `@api`, never a direct table read from here.
 */
export {
  CITATION_MARK,
  citationAttrs,
  citationIntegrity,
  citedRefs,
  hashCitedText,
  isCitationIntact,
  normalizeCitedText,
  readCitationSpans,
  type CitationAttrs,
  type CitationIntegrity,
  type CitationSpan,
} from './citations/citationMarks';

export { CitationMark, type CitationMarkOptions } from './citations/CitationMark';
export { CitationTrust, type CitationTrustOptions } from './citations/CitationTrust';
export {
  citationTrustPlugin,
  citationTrustState,
  setCitationTrustEnabled,
  setResolvedEvidence,
  TRUST_CLASS,
  type CitationTrustState,
} from './citations/citationTrustPlugin';
export { readCitationRanges, staleRanges, type CitationRange } from './citations/citationRanges';
export { useCitationTrust, type CitationTrustSummary } from './citations/useCitationTrust';
export { CitationTrustBar, type CitationTrustBarProps } from './citations/CitationTrustBar';

export {
  assessCitation,
  canonicalEvidenceValue,
  emptyVerdictCounts,
  hashEvidenceValue,
  isBacked,
  tallyVerdicts,
  type CitationAssessment,
  type CitationVerdict,
  type SealedCitationAttrs,
  type VerdictCounts,
} from './evidence/evidenceVerdict';

export {
  canReseal,
  isValidAttribution,
  type ResealAttribution,
  type ResealDecision,
} from './evidence/citationGovernance';
export { useArtifactEvidence, type ArtifactEvidenceStatus } from './evidence/useArtifactEvidence';

export {
  ARTIFACT_TEMPLATES,
  ARTIFACT_TEMPLATE_DOCS,
  artifactTemplate,
  type ArtifactTemplate,
  type TemplateSection,
  type TemplateOnMissing,
} from './templates/templates.generated';
export {
  blockedReason,
  planTemplate,
  templateEvidenceKinds,
  type EvidenceCounts,
  type SectionOutcome,
  type SectionPlan,
  type TemplatePlan,
} from './templates/templatePlan';

export {
  composeArtifact,
  type ComposableEvidence,
  type ComposeResult,
} from './compose/composeArtifact';

export {
  DOCUMENT_GROUND,
  DOCUMENT_INK,
  MIN_INK_CONTRAST,
  contrastRatio,
  darkenToContrast,
  parseHex,
  relativeLuminance,
  resolveDocumentTheme,
  type DocumentBrandInput,
  type DocumentTheme,
} from './brand/documentTheme';
export {
  documentThemeStyle,
  formatReportingPeriod,
  mastheadModel,
  type DocumentThemeStyle,
  type MastheadInput,
  type MastheadModel,
  type ReportingPeriod,
} from './brand/documentSurface';
export { useDocumentTheme, type DocumentThemeStatus } from './brand/useDocumentTheme';
export { onAccentText, resolveOrgTheme, type OrgAppearance } from './brand/orgTheme';

export type {
  ReportAssetSnapshot,
  ReportDataState,
  ReportJson,
  ReportMetadata,
  ReportMetricSnapshot,
  ReportNode,
  ReportProjection,
  ReportReviewState,
  ReportScope,
  ReportSnapshot,
  ReportSourceSnapshot,
  ReportTemplateSnapshot,
  ReportValidationResult,
  SavedReportRevision,
} from './reporting/types';
export { validateSavedReport, reviewAfterReportEdit } from './reporting/validateReport';
export { projectSavedReport } from './reporting/projectReport';
export { ReportEditor } from './report-editor/ReportEditor';
export {
  ReportEditorSaveError,
  type ReportEditorProps,
  type ReportSaveRequest,
} from './report-editor/types';
