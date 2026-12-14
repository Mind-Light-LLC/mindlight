/**
 * Public re-exports for Phil Phase 2 UI surfaces and data-standard contracts.
 * Kept in a dedicated module so `src/features/phil/index.ts` stays well under
 * the repository file-length cap.
 */

export {
  PhilActionReviewModal,
  type PhilActionReviewModalProps,
} from './components/PhilActionReviewModal';
export {
  PhilCitationDrawer,
  parseCitation,
  type PhilCitationDrawerProps,
  type PhilCitationField,
} from './components/PhilCitationDrawer';
export {
  DIETARY_OPTIONS,
  PhilVolunteerWaiverModal,
  TSHIRT_SIZES,
  type PhilVolunteerWaiverModalProps,
} from './components/PhilVolunteerWaiverModal';
export {
  PhilWorkspaceSetupCard,
  isToolExcluded,
  type PhilWorkspaceSetupCardProps,
  type SetupToolAccess,
  type SetupToolItem,
} from './components/PhilWorkspaceSetupCard';
export {
  PhilConnectorCard,
  resolveConnectorAuthMode,
  resolveConnectorCardSpec,
  type ConnectorCardStatusState,
  type PhilConnectorCardProps,
} from './components/PhilConnectorCard';
export {
  PhilConnector2faModal,
  type PhilConnector2faModalProps,
} from './components/PhilConnector2faModal';
export {
  PhilCsvMappingModal,
  type PhilCsvMappingModalProps,
} from './components/PhilCsvMappingModal';
export { PhilUndoToastBar, type PhilUndoToastBarProps } from './components/PhilUndoToastBar';
export {
  PHIL_CONNECT_CONFIRMED_EVENT,
  PhilConnectorStreamArrivalMount,
  usePhilConnectorStreamArrival,
} from './hooks/usePhilConnectorStreamArrival';
export { usePhilMessages, usePhilMessagesSetter } from './contexts/PhilStateContext';
export type { PhilMessage } from './types';

export {
  CANONICAL_COLUMN_TARGETS,
  isCanonicalColumnTarget,
  isStagedActionStale,
  resolveConnectorAccessForRole,
  validateVolunteerOnboardingSubmission,
  type Ab506Status,
  type Asc958RestrictionClass,
  type CanonicalColumnMapping,
  type CanonicalColumnTarget,
  type CanonicalIntakeDomain,
  type ConnectorAccessMode,
  type ConnectorAccessResolution,
  type ConnectorAuditAttribution,
  type ConnectorAuthMode,
  type ConnectorOwnershipScope,
  type OrgConnectorGrant,
  type PhilStakeholderRole,
  type StagedActionDiffRow,
  type StagedActionEnvelope,
  type StagedActionKind,
  type VolunteerDietaryPreference,
  type VolunteerOnboardingSubmission,
  type VolunteerOnboardingValidation,
  type VolunteerTshirtSize,
} from './contracts/philDataStandard';
