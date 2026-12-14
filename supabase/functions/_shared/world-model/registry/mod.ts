/**
 * Registry barrel — re-exports all capability types, catalog, resolution, and invocation.
 */

// Types
export type {
  Capability,
  CapabilityAccess,
  CapabilityScope,
  CapabilityDomain,
  CapabilityFilter,
  CapabilityInputSchema,
  CapabilityOutputSchema,
  CapabilityPreconditions,
  CapabilityContext,
  CapabilityResult,
  CapabilityHandler,
  SupabaseClient,
  SupabaseQueryBuilder,
  SupabaseFilterBuilder,
  ParameterDef,
} from './types.ts';

export { SCOPE_ORDER } from './types.ts';

// Catalog
export { CAPABILITY_CATALOG } from './catalog.ts';

// LOI write capabilities (folder + grounded LOI .docx). Declared for the LOI vertical's
// in-turn ACTION tools and STAGING ONLY in this slice: they are NOT folded into
// CAPABILITY_CATALOG here (no production opt-in); the live write handlers ship separately.
export { LOI_WRITE_CAPABILITIES } from './loiCapabilities.ts';

// Client-handler bridge writers (event-create, team-invite, member-task-assign,
// campaign-create). Folded into WRITE_CAPABILITIES / CAPABILITY_CATALOG; Edge
// handlers are fail-closed stubs; execution is ACTION_HANDLERS after approval.
export {
  CLIENT_BRIDGE_CAPABILITIES,
  CLIENT_BRIDGE_CAPABILITY_NAMES,
} from './clientBridgeCapabilities.ts';
export { DISCOVERY_WRITE_CAPABILITIES, WRITE_CAPABILITIES } from './writeCapabilities.ts';

// Backbone rail capabilities (CRM, Foundation GMS, Corporate CSR & live vetting).
export {
  BACKBONE_CRM_CAPABILITIES,
  BACKBONE_CRM_READ_CAPABILITIES,
  BACKBONE_CRM_WRITE_CAPABILITIES,
} from './backboneCrmCapabilities.ts';
export {
  BACKBONE_FOUNDATION_CAPABILITIES,
  BACKBONE_FOUNDATION_READ_CAPABILITIES,
  BACKBONE_FOUNDATION_WRITE_CAPABILITIES,
} from './backboneFoundationCapabilities.ts';
export {
  BACKBONE_CSR_VETTING_CAPABILITIES,
  BACKBONE_CSR_VETTING_READ_CAPABILITIES,
  BACKBONE_CSR_VETTING_WRITE_CAPABILITIES,
} from './backboneCsrVettingCapabilities.ts';

// World Lens (WL-01): global indicators, who works where, and the camera verb.
export {
  INDICATOR_CATALOG,
  WORLD_LENS_CAPABILITIES,
  WORLD_LENS_CAPABILITY_NAMES,
  configureWorldLensSources,
  placeIndexFrom,
  resetWorldLensSources,
  worldLensSources,
} from './worldLens/mod.ts';
export type {
  IndicatorBinding,
  OrgGeometry,
  OrgPresenceSource,
  WorkingOrg,
  WorldIndicatorSource,
  WorldLensSources,
  WorldPlaceIndex,
} from './worldLens/mod.ts';

// Resolution & invocation
export {
  filterByScope,
  invoke,
  resolveCapabilities,
  getCapabilityByName,
  listCapabilityDomains,
  listCapabilityTags,
} from './resolve.ts';

// Input validation
export { validateInput } from './validateInput.ts';
export type { ValidateInputResult } from './validateInput.ts';

// Helpers
export { clampLimit, fmtDate, fmtDateTime, toNumber } from './helpers.ts';
