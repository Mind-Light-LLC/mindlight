/**
 * Contract cards 5 through 9 for `planned_surfaces.verification`:
 * 5. Eligibility passes (`1x1`, `figure`), 6. Expiring proofs (`1x1`, `figure`),
 * 7. Emergency exceptions (`2x1`, `roster`), 8. Sources (`2x1`, `roster`),
 * 9. What we keep (`2x1`, `figure`).
 */
import { AlertTriangle, CalendarClock, Lock, Plug, Wallet } from 'lucide-react';
import type { StencilCardModule, StencilView } from '@features/widgets';
import { useEligibilityGrid } from './eligibilityGridContext';
import { EMERGENCY_EXCEPTION_COPY, S1, S2X1, S2X2 } from './eligibilityGridModel';
import {
  useEligibilityPassesExpandedModel,
  useEmergencyExceptionsExpandedModel,
  useExpiringProofsExpandedModel,
  useSourcesExpandedModel,
  useWhatWeKeepExpandedModel,
} from './passesAndPrivacyExpanded';
import {
  eligibilityPassesFigureModel,
  emergencyExceptionsRosterModel,
  expiringProofsFigureModel,
  sourcesRosterModel,
  whatWeKeepFigureModel,
} from './passesAndPrivacyFaces';
import { buildEligibilityModule } from './queueAndAssuranceCards';

export const ELIGIBILITY_PASSES_CARD: StencilCardModule = buildEligibilityModule({
  key: 'eligibility-passes',
  title: 'Eligibility passes',
  presets: [S1, S2X1],
  defaultSize: S1,
  icon: Wallet,
  size: 'lg',
  sentence: 'Active eligibility passes and partner reuses.',
  source: 'From active eligibility passes and resident consents.',
  stencil: {
    kind: 'figure',
    useModel: (view: StencilView) =>
      eligibilityPassesFigureModel(useEligibilityGrid().overview, view),
  },
  expanded: {
    kind: 'dossier-split',
    shape: 'ledger',
    useModel: useEligibilityPassesExpandedModel,
  },
});

export const EXPIRING_PROOFS_CARD: StencilCardModule = buildEligibilityModule({
  key: 'expiring-proofs',
  title: 'Expiring proofs',
  presets: [S1, S2X1],
  defaultSize: S1,
  icon: CalendarClock,
  size: 'lg',
  sentence: 'Proofs expiring in 14 days and renewal texts.',
  source: 'From eligibility receipts and document requests.',
  stencil: {
    kind: 'figure',
    useModel: (view: StencilView) => expiringProofsFigureModel(useEligibilityGrid().overview, view),
  },
  expanded: {
    kind: 'action-queue',
    shape: 'ledger',
    useModel: useExpiringProofsExpandedModel,
  },
});

export const EMERGENCY_EXCEPTIONS_CARD: StencilCardModule = buildEligibilityModule({
  key: 'emergency-exceptions',
  title: 'Emergency exceptions',
  presets: [S1, S2X1, S2X2],
  defaultSize: S2X1,
  icon: AlertTriangle,
  size: 'wide',
  sentence: EMERGENCY_EXCEPTION_COPY,
  source: 'From self-attested eligibility receipts.',
  stencil: {
    kind: 'roster',
    useModel: (view: StencilView) =>
      emergencyExceptionsRosterModel(useEligibilityGrid().overview, view),
  },
  expanded: {
    kind: 'action-queue',
    shape: 'ledger',
    useModel: useEmergencyExceptionsExpandedModel,
  },
});

export const SOURCES_CARD: StencilCardModule = buildEligibilityModule({
  key: 'sources',
  title: 'Sources',
  presets: [S1, S2X1],
  defaultSize: S2X1,
  icon: Plug,
  size: 'lg',
  sentence: 'Verification source connectors.',
  source: 'From verification source connectors.',
  stencil: {
    kind: 'roster',
    useModel: (view: StencilView) => sourcesRosterModel(view),
  },
  expanded: {
    kind: 'media-gallery',
    shape: 'wide',
    useModel: useSourcesExpandedModel,
  },
});

export const WHAT_WE_KEEP_CARD: StencilCardModule = buildEligibilityModule({
  key: 'what-we-keep',
  title: 'What we keep',
  presets: [S1, S2X1, S2X2],
  defaultSize: S2X1,
  icon: Lock,
  size: 'lg',
  sentence: 'Data minimization contract.',
  source: 'From the verification privacy contract.',
  stencil: {
    kind: 'figure',
    useModel: (view: StencilView) => whatWeKeepFigureModel(view),
  },
  expanded: {
    kind: 'dossier-split',
    shape: 'compact',
    useModel: useWhatWeKeepExpandedModel,
  },
});
