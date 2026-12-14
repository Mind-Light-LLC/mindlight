import type { ComponentType } from 'react';

import type { ProgramSurfaceModuleV1, ProgramSurfaceModuleType } from '@/lib/programSurfaceV1';

import { ConfidentialNotesModule } from '../modules/ConfidentialNotesModule/ConfidentialNotesModule';
import { InventoryCatalogModule } from '../modules/InventoryCatalogModule/InventoryCatalogModule';
import { KpiStripModule } from '../modules/KpiStripModule/KpiStripModule';
import { QuickLinksModule } from '../modules/QuickLinksModule/QuickLinksModule';
import { StagedRecordsModule } from '../modules/StagedRecordsModule/StagedRecordsModule';
import { RecordsModule } from '../records/RecordsModule';

export type ProgramSurfaceModuleProps = {
  module: ProgramSurfaceModuleV1;
  programId: string;
  /** Owning org id, threaded so stateful modules can scope record writes. */
  nonprofitId: string;
};

/**
 * `field_sites` and `volunteer_shifts` both resolve to `RecordsModule`, the one
 * renderer driven by a field spec in `module.config`. They were 32- and 19-line
 * display stubs that could never hold a row; they are now two configurations of
 * the same table rather than two components. `inventory_catalog` keeps its own
 * component because it carries direction and on-hand arithmetic a flat field
 * list cannot express, and the field-channel SMS router targets it by type.
 */
const REGISTRY: Record<ProgramSurfaceModuleType, ComponentType<ProgramSurfaceModuleProps>> = {
  inventory_catalog: InventoryCatalogModule,
  field_sites: RecordsModule,
  volunteer_shifts: RecordsModule,
  kpi_strip: KpiStripModule,
  quick_links: QuickLinksModule,
  // Work that moves through named stages (a case board, a run-up, a packet)
  // and the notes only some people may read. Added 2026-10-06; the notes
  // renderer stores nothing in program_surface_records.
  staged_records: StagedRecordsModule,
  confidential_notes: ConfidentialNotesModule,
};

export function resolveProgramSurfaceModule(
  type: ProgramSurfaceModuleType,
): ComponentType<ProgramSurfaceModuleProps> {
  return REGISTRY[type];
}

export function isRegisteredProgramSurfaceModuleType(
  type: string,
): type is ProgramSurfaceModuleType {
  return type in REGISTRY;
}

export const REGISTERED_PROGRAM_SURFACE_MODULE_TYPES = Object.keys(
  REGISTRY,
) as ProgramSurfaceModuleType[];
