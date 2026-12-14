/**
 * @module features/grants
 *
 * Grants Feature Module — Public API
 * ───────────────────────────────────
 * This barrel export defines EVERYTHING that other features
 * are allowed to import from the grants module.
 *
 * ✅  import { GrantsView, useGrants, grantsApi } from '@features/grants';
 * ❌  import GrantCard from '@features/grants/components/GrantCard';  // internal!
 *
 * If another feature needs something from inside this module,
 * add it to this file first — don't let them reach into internals.
 */
import { lazy } from 'react';

// ── View (the dashboard tab) ────────────────────────────────────────────────
// GrantsView resolves to the v2 Paper and Ink workspace. The legacy
// GrantsView.tsx was deleted after the cutover; the exported name is kept so the
// dashboard registry keeps importing `GrantsView` without knowing which one it is.
export { GrantWorkspaceV2 as GrantsView, GRANT_PORTFOLIO_SUBTABS } from './workspace-v2';

// ── Data Hook (React Query + cascade mutations) ─────────────────────────────
export { useGrants } from './useGrants';

// ── Card page: the cards other pages borrow (workspace-card-grid/cells.md) ───
// Home places `grants.deadlines`. The entry is lazy, so a surface that imports this
// barrel does not load the cards until a page mounts the host. Mount it under the
// route's Suspense with the organization, and build the page's registry from the modules
// it hands back. `useGrantsCardData` reads the same data inside it. Until the pop-up
// bodies stop being today's tab bodies, the host resolves to the Grants chunk.
export const GrantsCardsHost = lazy(() =>
  // eslint-disable-next-line no-restricted-syntax -- the borrowed cards load with the first page that places one, not with every surface that imports this barrel
  import('./grid/GrantsCardsHost').then((host) => ({ default: host.GrantsCardsHost })),
);
export type { BorrowedGrantsCards, GrantsCardsHostProps } from './grid/GrantsCardsHost';
export { useGrantsPageData as useGrantsCardData } from './grid/data/GrantsPageDataProvider';
export type { GrantsPageData as GrantsCardData } from './grid/data/GrantsPageDataProvider';

// ── API Domain (business logic + Supabase calls) ────────────────────────────

// ── Server-side multi-signal grant fit ranking ───────────────────────────────
export {
  bandColors as grantFitBandColors,
  bandLabel as grantFitBandLabel,
} from './hooks/useGrantFitRanking';
export type {
  GrantFitBand,
  GrantFitReason,
  GrantFitResult,
  GrantFitWarning,
} from './hooks/useGrantFitRanking';

// ── Editor Components (used by the dashboard) ───────────────────────────────
export { default as AddGrantModal } from './editor/AddGrantModal';
export { default as PlaybooksPanel } from './workspace-v2/portfolio/playbooks/PlaybooksPanel';

// ── Auditable eligibility trail (persisted per application) ──────────────────
// The trail's verdict enum keeps its historical exported alias
// (EligibilityTrailVerdict) so consumers are explicit about which verdict
// vocabulary they mean.
export { readEligibilityTrail } from './types/eligibilityTrail';
export type {
  EligibilityTrail,
  EligibilityCriterion,
  EligibilityCitation,
  EligibilitySource,
  EligibilityStatus,
  EligibilityVerdict as EligibilityTrailVerdict,
} from './types/eligibilityTrail';

// ── Wave 2: Grounded Section Drafting, Compliance, Citations ─────────────────
export { ComplianceRulePanel } from './components/ComplianceRulePanel';
export type { ComplianceRulePanelProps } from './components/ComplianceRulePanel';
export { PhilSectionDrafter } from './components/PhilSectionDrafter';
export type { PhilSectionDrafterProps } from './components/PhilSectionDrafter';
export { CitationChip } from './components/CitationChip';
export type { CitationChipProps } from './components/CitationChip';
export type { SectionKind, SectionStatus } from './hooks/useGrantSections';
export type { LibraryItem } from './hooks/philDraftSession';
export { useGrantSections } from './hooks/useGrantSections';
export type { GrantSection, UseGrantSectionsResult } from './hooks/useGrantSections';
export { useGrantMilestones } from './hooks/useGrantMilestones';
export type { GrantMilestone, UseGrantMilestonesResult } from './hooks/useGrantMilestones';
export { usePhilSectionDraft } from './hooks/usePhilSectionDraft';
export type {
  PhilCitation,
  UsePhilSectionDraftResult,
  PhilSectionDraftContext,
} from './hooks/usePhilSectionDraft';

// ── Wave 3: data tables ──────────────────────────────────────────────────────
export { BrandedGrid } from './components/BrandedGrid';
export type { BrandedGridProps } from './components/BrandedGrid';
export type {
  ColumnType,
  ColumnSchema,
  CellValue,
  RowData,
  GrantDataTable,
} from './components/BrandedGrid/brandedGridTypes';
export { useGrantDataTable } from './hooks/useGrantDataTable';
export type { UseGrantDataTableArgs, UseGrantDataTableResult } from './hooks/useGrantDataTable';
export {
  DATA_TABLE_TEMPLATES,
  BUDGET_SIMPLE_COLUMNS,
  PERSONNEL_TABLE_COLUMNS,
  templateColumns,
} from './constants/dataTableTemplates';
export type { DataTableTemplate, DataTableTemplateKey } from './constants/dataTableTemplates';
export { exportGrantWorkspacePdf } from './editor/exportGrantWorkspacePdf';
export type {
  ExportGrantWorkspacePdfArgs,
  ExportGrantWorkspacePdfResult,
} from './editor/exportGrantWorkspacePdf';

// ── Wave 1: PDF intake pipeline ──────────────────────────────────────────────
export { default as GrantIntakeUploader } from './components/GrantIntakeUploader';
export type { GrantIntakeUploaderProps } from './components/GrantIntakeUploader';
export { default as GrantIntakeFeed } from './components/GrantIntakeFeed';
export type { GrantIntakeFeedProps } from './components/GrantIntakeFeed';
export { buildWorkspaceFromExtract } from './utils/buildWorkspaceFromExtract';
export type { BuildWorkspaceInput, BuildWorkspaceResult } from './utils/buildWorkspaceFromExtract';
export type { IntakeSourceAdapter, IntakeStatus } from './types/intake';

// ── Wave 4: library flywheel ──────────────────────────────────────────────
export { useGrantSectionApprove } from './hooks/useGrantSectionApprove';
export type {
  UseGrantSectionApproveResult,
  ApproveSectionResult,
} from './hooks/useGrantSectionApprove';
export type { CitedEvidence as GrantAnswerCitedEvidence } from './types/grantKbProvenance';

// Discovery feedback: the ruled-out list and the typed corrections to it.
export {
  RuledOutList,
  NotRelevantMenu,
  DiscoveryFeedbackPanel,
  useDiscoveryDismissals,
  DISMISSAL_REASONS,
  CORRECTION_REASON,
  ALL_FEEDBACK_REASONS,
  EXCLUSION_LABELS,
  scopeForReason,
  signalForReason,
  mayInformSharedPredicate,
  readRuledOutRow,
  readRuledOutRows,
  readExclusionReason,
  withoutDismissed,
} from './discovery';
export type {
  RuledOutListProps,
  NotRelevantMenuProps,
  DiscoveryFeedbackPanelProps,
  RuledOutRow,
  ExclusionReason,
  DismissalReason,
  CorrectionReason,
  FeedbackReason,
  DismissalScope,
  DismissalSignal,
  DismissalReasonSpec,
  FeedbackReasonSpec,
} from './discovery';
