/**
 * @module features/org-record
 *
 * Day-one Home: the perceive snapshot and What Phil Found 3-column record.
 * Import only via this barrel. No deep imports from outside.
 */
export { OrgRecordHome, type OrgRecordHomeProps } from './OrgRecordHome';
export { deriveOrgRecord, identitySource, public990ListsPrograms } from './orgRecordModel';
export { composePhilFirstTurn, type PhilFirstTurnRecord } from './composePhilFirstTurn';
export { shouldOpenOrgRecord, type ShouldOpenOrgRecordInput } from './shouldOpenOrgRecord';
export { hasSeenOrgRecord, markOrgRecordSeen } from './orgRecordSeen';
export {
  CONNECTED_TOOLS_STORAGE_KEY,
  computeFunctionalSplit,
  countWordCapitalized,
  defaultGrantsFor,
  defaultProgramsFor,
  extractWebsiteDomain,
  formatEinDisplay,
  readConnectedToolsFromStorage,
  resolveDayOneViewModel,
  type DayOneResolvedViewModel,
  type ResolveDayOneViewModelInput,
} from './dayOneHomeData';
export type {
  DayOneState,
  OrgRecordBundle,
  OrgRecordCtaTarget,
  OrgRecordDeriveInput,
  OrgRecordFinancialsSnapshot,
  OrgRecordGrantMatchItem,
  OrgRecordIdentityInput,
  OrgRecordObject,
  OrgRecordObjectId,
  OrgRecordProgramItem,
  OrgRecordSourceKind,
} from './types';
export { DAY_ONE_OBJECTS } from './types';
