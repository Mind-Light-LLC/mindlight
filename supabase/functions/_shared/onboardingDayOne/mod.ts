/**
 * Day-one onboarding, shared by the web wizard and Phil over iMessage.
 * Import from here; the files beside it are the implementation.
 */
export {
  formatEin9,
  lookupOrganizationByEin,
  lookupPublicNonprofitRegistry,
  parseRegistryOrganization,
  type PublicRegistryMatch,
  type RegistryFiling,
  type RegistryOrganization,
} from './registryLookup.ts';
export {
  buildSiteBriefPrompt,
  EMPTY_SITE_BRIEF,
  findContactEmail,
  parseSiteBriefResult,
  programPages,
  readSiteBrief,
  type SiteBrief,
  type SiteProgram,
} from './siteBrief.ts';
export {
  buildDayOneBrief,
  composeDayOneBrief,
  financesFromFiling,
  mergePrograms,
  pickPrincipalOfficer,
  readOnFileRecord,
  type BriefSource,
  type DayOneBrief,
  type DayOneFinances,
  type DayOneOfficer,
  type DayOneProgram,
  type OnFileRecord,
  type Sourced,
} from './dayOneBrief.ts';
