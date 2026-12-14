/**
 * @module features/program-surfaces
 */
export { useProgramSurface } from './hooks/useProgramSurface';
export {
  buildProgramRecordRollup,
  EMPTY_ROLLUP,
  useProgramRecordRollup,
} from './hooks/useProgramRecordRollup';
export type {
  ProgramModuleRollup,
  ProgramRecordRollup,
  ProgramTypeRollup,
  UseProgramRecordRollupResult,
} from './hooks/useProgramRecordRollup';
export { isRecordsBearingType, resolveRecordsSpec } from './records/recordFieldSpec';
export type { RecordFieldSpec, RecordsSpec } from './records/recordFieldSpec';
export {
  isRegisteredProgramSurfaceModuleType,
  REGISTERED_PROGRAM_SURFACE_MODULE_TYPES,
  resolveProgramSurfaceModule,
} from './registry/moduleRegistry';
export type { ProgramSurfaceModuleProps } from './registry/moduleRegistry';

export {
  isProgramSurfacesEnabled,
  parseProgramSurfaceFromWorkspaceConfig,
  parseProgramSurfaceV1,
  PROGRAM_SURFACE_MAX_MODULES,
  PROGRAM_SURFACE_MODULE_TYPES,
  PROGRAM_SURFACE_VERSION,
} from '@/lib/programSurfaceV1';

export type {
  ProgramSurfaceModuleLayout,
  ProgramSurfaceModuleType,
  ProgramSurfaceModuleV1,
  ProgramSurfaceModuleVisibility,
  ProgramSurfaceV1,
} from '@/lib/programSurfaceV1';

// The whole-program workbook (one .xlsx, a tab per module). Pure builders; the
// workspace's pulse strip owns the trigger.
export { buildProgramWorkbook, downloadWorkbook, workbookFileName } from './lib/programWorkbook';
export type { BuildProgramWorkbookArgs, WorkbookOutcomeRow } from './lib/programWorkbook';

export {
  InventoryList,
  type InventoryListProps,
  type InventorySenderBadge,
} from './modules/InventoryCatalogModule/InventoryList';
export {
  computeInventoryTotals,
  parseInventoryItem,
  type InventoryItemData,
} from './modules/InventoryCatalogModule/inventoryModel';
