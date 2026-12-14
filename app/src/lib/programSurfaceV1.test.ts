import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  appendModuleToSurface,
  createProgramSurfaceModule,
  defaultModuleConfig,
  isProgramSurfacesEnabled,
  modulesVisibleTo,
  parseProgramSurfaceV1,
  PROGRAM_SURFACE_MAX_MODULES,
  type ProgramSurfaceV1,
} from './programSurfaceV1';

const validModule = {
  id: 'mod-1',
  type: 'inventory_catalog',
  title: 'Inventory',
  layout: 'full',
  config: { directions: ['inbound', 'outbound'] },
  visibility: 'staff',
};

describe('parseProgramSurfaceV1', () => {
  it('parses a valid surface', () => {
    const result = parseProgramSurfaceV1({
      surfaceVersion: 1,
      headline: 'Food pantry home',
      modules: [validModule],
    });
    expect(result.ok).toBe(true);
    expect(result.surface?.modules).toHaveLength(1);
    expect(result.surface?.modules[0]?.type).toBe('inventory_catalog');
    expect(result.issues).toHaveLength(0);
  });

  it('rejects invalid root', () => {
    const result = parseProgramSurfaceV1(null);
    expect(result.ok).toBe(false);
    expect(result.surface).toBeNull();
  });

  it('rejects wrong surfaceVersion', () => {
    const result = parseProgramSurfaceV1({ surfaceVersion: 2, modules: [validModule] });
    expect(result.ok).toBe(false);
  });

  it('drops unknown module types and reports them', () => {
    const result = parseProgramSurfaceV1({
      surfaceVersion: 1,
      modules: [
        validModule,
        { id: 'x', type: 'custom_widget', title: 'Bad', layout: 'full', visibility: 'staff' },
      ],
    });
    expect(result.ok).toBe(true);
    expect(result.surface?.modules).toHaveLength(1);
    expect(result.droppedModuleTypes).toContain('custom_widget');
  });

  it(`caps modules at ${PROGRAM_SURFACE_MAX_MODULES}`, () => {
    const modules = Array.from({ length: 10 }, (_, i) => ({
      ...validModule,
      id: `mod-${i}`,
      title: `Inventory ${i}`,
    }));
    const result = parseProgramSurfaceV1({ surfaceVersion: 1, modules });
    expect(result.ok).toBe(true);
    expect(result.surface?.modules).toHaveLength(PROGRAM_SURFACE_MAX_MODULES);
    expect(result.issues.some((i) => i.includes('only the first'))).toBe(true);
  });

  it('requires at least one valid module', () => {
    const result = parseProgramSurfaceV1({
      surfaceVersion: 1,
      modules: [{ id: 'x', type: 'unknown', title: 'X', layout: 'full', visibility: 'staff' }],
    });
    expect(result.ok).toBe(false);
  });
});

describe('surface builders', () => {
  it('creates a module with defaults and the given id', () => {
    const mod = createProgramSurfaceModule('inventory_catalog', '', 'id-1');
    expect(mod).toMatchObject({
      id: 'id-1',
      type: 'inventory_catalog',
      title: 'Inventory',
      layout: 'full',
      visibility: 'staff',
    });
    expect(mod.config).toMatchObject({ unitLabel: 'items' });
  });

  it('trims a custom title and keeps it', () => {
    const mod = createProgramSurfaceModule('volunteer_shifts', '  Saturday crew  ', 'id-2');
    expect(mod.title).toBe('Saturday crew');
  });

  it('creates a surface from null when appending the first module', () => {
    const mod = createProgramSurfaceModule('inventory_catalog', 'Pantry', 'id-3');
    const surface = appendModuleToSurface(null, mod);
    expect(surface.surfaceVersion).toBe(1);
    expect(surface.modules).toHaveLength(1);
    expect(surface.modules[0]?.id).toBe('id-3');
  });

  it('preserves existing modules and headline when appending', () => {
    const base = appendModuleToSurface(
      null,
      createProgramSurfaceModule('inventory_catalog', 'A', 'id-a'),
    );
    const withHeadline = { ...base, headline: 'Pantry home' };
    const next = appendModuleToSurface(
      withHeadline,
      createProgramSurfaceModule('quick_links', 'Links', 'id-b'),
    );
    expect(next.headline).toBe('Pantry home');
    expect(next.modules.map((m) => m.id)).toEqual(['id-a', 'id-b']);
  });

  it('caps appended modules at the max', () => {
    let surface = appendModuleToSurface(
      null,
      createProgramSurfaceModule('inventory_catalog', 'A', 'id-0'),
    );
    for (let i = 1; i < 12; i += 1) {
      surface = appendModuleToSurface(
        surface,
        createProgramSurfaceModule('quick_links', `L${i}`, `id-${i}`),
      );
    }
    expect(surface.modules).toHaveLength(PROGRAM_SURFACE_MAX_MODULES);
  });
});

describe('modulesVisibleTo', () => {
  const surface: ProgramSurfaceV1 = {
    surfaceVersion: 1,
    modules: [
      {
        id: 's',
        type: 'kpi_strip',
        title: 'Staff',
        layout: 'full',
        config: {},
        visibility: 'staff',
      },
      {
        id: 'v',
        type: 'quick_links',
        title: 'Volunteer',
        layout: 'full',
        config: {},
        visibility: 'volunteer',
      },
      {
        id: 'b',
        type: 'field_sites',
        title: 'Both',
        layout: 'full',
        config: {},
        visibility: 'both',
      },
    ],
  };

  it('shows staff their own modules plus shared ones, never volunteer-only', () => {
    expect(modulesVisibleTo(surface, 'staff').map((m) => m.id)).toEqual(['s', 'b']);
  });

  it('shows volunteers their own modules plus shared ones, never staff-only', () => {
    expect(modulesVisibleTo(surface, 'volunteer').map((m) => m.id)).toEqual(['v', 'b']);
  });

  it('returns every module when all are staff-visible (the shape created today)', () => {
    const allStaff: ProgramSurfaceV1 = {
      surfaceVersion: 1,
      modules: surface.modules.map((m) => ({ ...m, visibility: 'staff' as const })),
    };
    expect(modulesVisibleTo(allStaff, 'staff')).toHaveLength(3);
  });
});

describe('isProgramSurfacesEnabled', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('is enabled by default (unset env)', () => {
    vi.stubEnv('VITE_PROGRAM_SURFACES', '');
    expect(isProgramSurfacesEnabled()).toBe(true);
  });

  it('stays enabled when set to 1', () => {
    vi.stubEnv('VITE_PROGRAM_SURFACES', '1');
    expect(isProgramSurfacesEnabled()).toBe(true);
  });

  it('goes dark only when explicitly set to 0', () => {
    vi.stubEnv('VITE_PROGRAM_SURFACES', '0');
    expect(isProgramSurfacesEnabled()).toBe(false);
  });
});

describe('staged records and confidential notes', () => {
  it('parses both types and keeps their config', () => {
    const result = parseProgramSurfaceV1({
      surfaceVersion: 1,
      modules: [
        createProgramSurfaceModule('staged_records', 'Cases', 'board'),
        {
          ...createProgramSurfaceModule('confidential_notes', 'Notes', 'notes'),
          config: { for: 'board' },
        },
      ],
    });
    expect(result.ok).toBe(true);
    expect(result.droppedModuleTypes).toEqual([]);
    expect(result.surface?.modules.map((m) => m.type)).toEqual([
      'staged_records',
      'confidential_notes',
    ]);
    expect(result.surface?.modules[1]?.config.for).toBe('board');
  });

  it('starts a staged-records tool with three stages and a terminal one', () => {
    const config = defaultModuleConfig('staged_records') as {
      stages: Array<{ terminal?: boolean }>;
    };
    expect(config.stages).toHaveLength(3);
    expect(config.stages[2]?.terminal).toBe(true);
    expect(defaultModuleConfig('confidential_notes')).toEqual({ for: '' });
  });
});
