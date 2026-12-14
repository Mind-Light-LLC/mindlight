/**
 * @module features/auth
 *
 * Authentication flows: login, signup, stakeholder role doors, route guards, staff sign-in.
 */

export { default as LoginPage } from './LoginPage';
export { default as LogoutScreen } from './LogoutScreen';
export { default as ResetPassword } from './ResetPassword';
export { default as CreateAccountPage } from './createAccount/CreateAccountPage';
export { default as StakeholderRoleDoorPicker } from './createAccount/StakeholderRoleDoorPicker';
export { default as FastStakeholderOnboardingStep } from './createAccount/FastStakeholderOnboardingStep';
export { FunderIntentPlaceholder } from './funder';
export { default as WorkspaceAccessPendingPage } from './WorkspaceAccessPendingPage';
export { default as WorkspaceQuote, WORKSPACE_QUOTE_DEFAULT } from './WorkspaceQuote';
export { default as WorkspaceAccessHelpPage } from './WorkspaceAccessHelpPage';
export { default as WorkspaceAccessRetryPage } from './WorkspaceAccessRetryPage';
export { default as NoWorkspacePage } from './NoWorkspacePage';
export { default as ProtectedRoute } from './ProtectedRoute';
export { default as DashboardAccessRoute } from './DashboardAccessRoute';
export { default as AuthNavigationBridge } from './AuthNavigationBridge';
export { default as SecretAccessLock } from './SecretAccessLock';
export { default as StaffLoginPage } from './staff/StaffLoginPage';
export {
  ACCOUNT_TYPE_DOORS,
  STAKEHOLDER_DOOR_ICONS,
  STAKEHOLDER_ROLE_DOORS,
  parseCreateAccountSearch,
  resolveDoorDestination,
} from './createAccount/accountTypeDoor';
export type {
  AccountTypeDoor,
  StakeholderDoorIconName,
  StakeholderRoleDoorOption,
} from './createAccount/accountTypeDoor';
export { default as LegalAssentCheckbox } from './shared/LegalAssentCheckbox';
export { useCreateAccountFlow } from './createAccount/hooks/useCreateAccountFlow';
export type {
  CreateAccountProgressStage,
  ProvisionRefusal,
} from './createAccount/hooks/useCreateAccountFlow';
export type { CreateAccountInput } from './createAccount/hooks/createAccountFlowTypes';
export {
  clearCreateAccountResumeState,
  readCreateAccountResumeState,
  writeCreateAccountResumeState,
} from './createAccount/hooks/createAccountResumeState';
export type { CreateAccountResumeState } from './createAccount/hooks/createAccountResumeState';
export { evaluateEmailOrgMatch, extractHostFromUrl } from './createAccount/utils/emailDomainMatch';
export type { EmailOrgMatchResult } from './createAccount/utils/emailDomainMatch';
