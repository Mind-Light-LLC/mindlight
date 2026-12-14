/**
 * Domain model barrel — re-exports all entity types and the snapshot.
 */

// Core primitives
export type {
  EntityId,
  ISODateTime,
  ISODate,
  MonetaryAmount,
  BaseEntity,
  Provenance,
  Visibility,
  LifecycleStatus,
} from './types.ts';

// Organization
export type {
  Organization,
  OrganizationIdentity,
  OrganizationPublicProfile,
  OrganizationFlags,
  PlanType,
  SubscriptionStatus,
  GeoLocation,
} from './organization.ts';
export { deriveOrganizationFlags, isOrganizationId } from './organization.ts';

// Place and Indicator (the World Lens: where, and what is measured there)
export type { Place, PlaceAdminLevel, PlaceBbox, PlaceCentroid, PlaceId } from './place.ts';
export { adminLevelOf, isIso3, isPCode, normalizePlaceId, unionBbox } from './place.ts';
export type {
  Indicator,
  IndicatorCode,
  IndicatorConfidence,
  IndicatorGap,
  IndicatorGapReason,
  IndicatorReading,
  IndicatorSourceId,
  IndicatorUnit,
} from './indicator.ts';
export { INDICATOR_CODES, indicatorRowRef, isIndicatorCode, isIndicatorGap } from './indicator.ts';

// Nonprofit spec — canonical "showcase-ready" definition + completeness scoring
export type {
  NonprofitSpec,
  NonprofitSpecField,
  NonprofitSpecTier,
  NonprofitEligibility,
  CompletenessTier,
  CompletenessResult,
  NonprofitRecordLike,
} from './organizationSpec.ts';
export {
  NONPROFIT_SPEC,
  REQUIRED_FIELDS,
  assessNonprofitCompleteness,
} from './organizationSpec.ts';

// Program
export type { Program, ProgramStatus, ProgramFinancialRollup, ProgramSummary } from './program.ts';
export { buildProgramFinancialRollup } from './program.ts';

// Financial transaction (internal-only; no PII)
export type {
  FinancialTransaction,
  FinancialTransactionSummary,
  FinancialTransactionSummaryStats,
  FinancialTransactionSource,
  FinancialTransactionType,
  FinancialFundType,
  FinancialTransactionStatus,
} from './financialTransaction.ts';
export { summarizeFinancialTransactions, isRestrictedFundType } from './financialTransaction.ts';

// Cross-pillar org-wide rollup (derived from snapshot)
export type {
  CrossPillarRollup,
  RevenueBySource,
  GrantsByStatus,
  ProgramBurn,
} from './crossPillarRollup.ts';
export { buildCrossPillarRollup } from './crossPillarRollup.ts';

// Grant
export type {
  WorkspaceGrant,
  WorkspaceGrantStatus,
  WorkspaceGrantSummary,
  GrantOpportunity,
  Funder,
} from './grant.ts';
export { OPEN_GRANT_STATUSES, CLOSED_GRANT_STATUSES, isOpenGrantStatus } from './grant.ts';

// Grant Application
export type {
  GrantApplication,
  GrantApplicationStatus,
  GrantApplicationSummary,
  ApplicationQuestion,
  DocumentChecklistItem,
} from './grantApplication.ts';

// Campaign
export type {
  Campaign,
  CampaignStatus,
  CampaignSummary,
  CampaignPublicSummary,
} from './campaign.ts';

// Event
export type { Event, EventStatus, EventSummary, EventPublicSummary } from './event.ts';

// Donation
export type { Donation, DonationStatus, DonationType, DonationSummary } from './donation.ts';

// Team
export type { TeamMember, TeamMemberStatus, TeamRole, TeamMemberSummary } from './team.ts';

// Org-record assertions (current facts; chat residue stays off the snapshot)
export type { OrgAssertion, AssertionOrigin, ProvidedOrInferred } from './assertion.ts';
export {
  currentOrgAssertions,
  formatAssertionPromptLines,
  memoryEntryLicensesOrgClaim,
  projectFieldFact,
  projectLedgerAssertion,
  projectMemoryEntry,
  readProvidedOrInferred,
} from './assertion.ts';

// Snapshot (world state)
export type { WorldModelSnapshot, EntityClass, DayOneEntityClass, OrgRollup } from './snapshot.ts';
export { createEmptySnapshot, isEntityLoaded, DAY_ONE_ENTITY_CLASSES } from './snapshot.ts';

// Day-one five-object coverage (loaded / empty / gap). Knowledge is a sidecar.
export type {
  DayOneCoverage,
  DayOneHints,
  DayOneObject,
  DayOneObjectRecord,
  DayOneState,
} from './dayOneCoverage.ts';
export {
  DAY_ONE_MONEY_GAP_TEXT,
  DAY_ONE_OBJECTS,
  DAY_ONE_PROGRAMS_990_GAP_TEXT,
  assessDayOneCoverage,
  dayOneFramingLines,
  hasPublicListedPrograms,
  isDayOneComplete,
  moneyFramingLooksZero,
  programsFramingLooksEmpty,
  public990ListsPrograms,
  shouldAbstainOnSpend,
} from './dayOneCoverage.ts';
export {
  composeFirstTurnRecord,
  grantFitAsk,
  pickFirstTurnAsk,
  SPEND_ASK,
} from './firstTurnRecord.ts';
export type { FirstTurnRecord } from './firstTurnRecord.ts';

// Projections
export type {
  PublicNonprofitProfile,
  PublicProgramSummary,
  PublicCampaignSummary,
  PublicEventSummary,
} from './projections.ts';
export { toPublicProfile, deriveMission } from './projections.ts';

// Wikidata nonprofit domain model
export * from './wikidataNonprofitModel.ts';
