/**
 * Stakeholder workspaces domain barrel: scope-safe custom workspaces, Store
 * rows with CSV import, card size layouts, the six-discipline card catalog,
 * discipline palette and authority specs, and the Phil principal envelope.
 */

export * from './types';
export * from './disciplineSpecs';
export * from './benefitPortalRegistry';
export {
  CSV_STORE_MAX_CELL_LENGTH,
  CSV_STORE_MAX_COLUMNS,
  CSV_STORE_MAX_ROWS,
  coerceCell,
  inferColumnType,
  inferCsvStore,
  normalizeDate,
  parseCsv,
  sanitizeCell,
  toColumnKeys,
  type CsvStoreInference,
} from './csvStoreInference';
export {
  CARD_LAYOUTS_TABLE,
  CSV_IMPORT_CHUNK_SIZE,
  STORE_ROWS_TABLE,
  WORKSPACES_TABLE,
  createStakeholderWorkspacesApi,
  stakeholderWorkspacesApi,
  type DbRecord,
  type DbResult,
  type StakeholderWorkspacesApi,
  type StakeholderWorkspacesDb,
  type WorkspaceQueryBuilder,
} from './stakeholderWorkspacesApi';
export { requireScopeId, slugifyWorkspaceLabel } from './stakeholderWorkspacesRows';
export {
  STAKEHOLDER_CARD_CATALOG,
  findStakeholderRoom,
  resolveCardAuthority,
  resolveCardDefaultRelay,
  resolveCardDocumentSpec,
  resolveCardStencil,
  resolveRoomLayout,
  roomsForStakeholder,
  type CatalogIconName,
  type DisciplineCardMeta,
  type ResolvedRoomCard,
  type StakeholderCardDefinition,
  type StakeholderCardLineage,
  type StakeholderCatalogEntry,
  type StakeholderEmptyDoor,
  type StakeholderRoomDefinition,
} from './stakeholderCardCatalog';
export {
  BACKBONE_CAPABILITIES_BY_HAT,
  buildViewerPrincipalEnvelope,
  envelopeToPhilSignals,
  resolveBackboneCapabilitiesForHat,
  type EnvelopeScopeKind,
  type PhilEnvelopeSignals,
  type ViewerPrincipalEnvelope,
  type ViewerPrincipalEnvelopeInput,
} from './philPrincipalEnvelope';
