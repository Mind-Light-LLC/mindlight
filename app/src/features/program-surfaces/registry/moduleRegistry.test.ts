import { describe, expect, it } from 'vitest';

import {
  isRegisteredProgramSurfaceModuleType,
  REGISTERED_PROGRAM_SURFACE_MODULE_TYPES,
  resolveProgramSurfaceModule,
} from './moduleRegistry';

describe('moduleRegistry', () => {
  it('registers every allowed module type', () => {
    expect(REGISTERED_PROGRAM_SURFACE_MODULE_TYPES).toContain('inventory_catalog');
    expect(REGISTERED_PROGRAM_SURFACE_MODULE_TYPES).toContain('kpi_strip');
    expect(REGISTERED_PROGRAM_SURFACE_MODULE_TYPES).toContain('quick_links');
    expect(REGISTERED_PROGRAM_SURFACE_MODULE_TYPES).toContain('staged_records');
    expect(REGISTERED_PROGRAM_SURFACE_MODULE_TYPES).toContain('confidential_notes');
  });

  it('draws the two parts added for work that moves through stages', () => {
    expect(resolveProgramSurfaceModule('staged_records')).toBeTypeOf('function');
    expect(resolveProgramSurfaceModule('confidential_notes')).toBeTypeOf('function');
  });

  it('resolves a component for inventory_catalog', () => {
    const Component = resolveProgramSurfaceModule('inventory_catalog');
    expect(Component).toBeTypeOf('function');
  });

  it('rejects unknown types', () => {
    expect(isRegisteredProgramSurfaceModuleType('custom_widget')).toBe(false);
  });
});
