export {
  STAKEHOLDER_PHIL_COPY,
  getStakeholderPhilCopy,
  getStakeholderPillPlaceholder,
  getStakeholderStarterPrompts,
  mapPrincipalToPhilRole,
  normalizeStakeholderPrincipalKind,
  type StakeholderPhilCopyEntry,
  type StakeholderPhilPromptStarter,
} from './stakeholderPhilRoleMap';

export {
  PHIL_OPEN_ISLAND_EVENT,
  STAKEHOLDER_PHIL_ACTION_REVIEW_EVENT,
  STAKEHOLDER_PHIL_CITATION_EVENT,
  STAKEHOLDER_PHIL_CSV_MAPPER_EVENT,
  STAKEHOLDER_PHIL_MODAL_CLOSE_EVENT,
  STAKEHOLDER_PHIL_VOLUNTEER_WAIVER_EVENT,
  askPhilFromStakeholderSurface,
  closeStakeholderPhilModal,
  openPhilActionReview,
  openPhilCitation,
  openPhilCsvMapper,
  openVolunteerWaiver,
  useStakeholderPhilBridge,
  type AskPhilStakeholderOptions,
  type BeneficiaryPassActivationTarget,
  type OpenPhilActionReviewRequest,
  type OpenPhilCitationFn,
  type OpenPhilCitationRequest,
  type OpenPhilCsvMapperRequest,
  type OpenVolunteerWaiverRequest,
  type ShiftHoldApprovalActionTarget,
  type StakeholderPhilBridgeValue,
  type StakeholderStagedActionTarget,
  type UseStakeholderPhilBridgeOptions,
} from './useStakeholderPhilBridge';

export {
  StakeholderPhilActionHost,
  type StakeholderPhilActionHostProps,
} from './StakeholderPhilActionHost';
