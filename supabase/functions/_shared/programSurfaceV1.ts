/**
 * ProgramSurface v1 — Edge mirror of src/lib/programSurfaceV1.ts
 * Declarative program home modules stored on nonprofit_programs.workspace_config.
 */

export const PROGRAM_SURFACE_VERSION = 1 as const;
export const PROGRAM_SURFACE_MAX_MODULES = 8;

export const PROGRAM_SURFACE_MODULE_TYPES = [
  'inventory_catalog',
  'field_sites',
  'volunteer_shifts',
  'kpi_strip',
  'quick_links',
  // Added 2026-10-06, mirrored from src/lib/programSurfaceV1.ts.
  'staged_records',
  'confidential_notes',
] as const;

export type ProgramSurfaceModuleType = (typeof PROGRAM_SURFACE_MODULE_TYPES)[number];

export type ProgramSurfaceModuleLayout = 'full' | 'half';
export type ProgramSurfaceModuleVisibility = 'staff' | 'volunteer' | 'both';

export type ProgramSurfaceModuleV1 = {
  id: string;
  type: ProgramSurfaceModuleType;
  title: string;
  layout: ProgramSurfaceModuleLayout;
  config: Record<string, unknown>;
  visibility: ProgramSurfaceModuleVisibility;
};

export type ProgramSurfaceV1 = {
  surfaceVersion: typeof PROGRAM_SURFACE_VERSION;
  headline?: string;
  modules: ProgramSurfaceModuleV1[];
  generatedFrom?: {
    creationSessionHash?: string;
    philTurnId?: string;
  };
};

export type ParseProgramSurfaceResult = {
  ok: boolean;
  surface: ProgramSurfaceV1 | null;
  issues: string[];
  droppedModuleTypes: string[];
};

const MODULE_TYPE_SET = new Set<string>(PROGRAM_SURFACE_MODULE_TYPES);
const VISIBILITY_SET = new Set<string>(['staff', 'volunteer', 'both']);
const LAYOUT_SET = new Set<string>(['full', 'half']);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function parseModule(
  raw: unknown,
  index: number,
): {
  module: ProgramSurfaceModuleV1 | null;
  issues: string[];
  droppedType: string | null;
} {
  const issues: string[] = [];
  if (!isPlainObject(raw)) {
    issues.push(`Module ${index + 1} must be an object.`);
    return { module: null, issues, droppedType: null };
  }

  const typeRaw = typeof raw.type === 'string' ? raw.type.trim() : '';
  if (!MODULE_TYPE_SET.has(typeRaw)) {
    issues.push(
      typeRaw
        ? `Module ${index + 1} has unsupported type "${typeRaw}".`
        : `Module ${index + 1} is missing a type.`,
    );
    return { module: null, issues, droppedType: typeRaw || null };
  }

  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  if (!id) issues.push(`Module ${index + 1} (${typeRaw}) requires an id.`);

  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  if (!title) issues.push(`Module ${index + 1} (${typeRaw}) requires a title.`);

  const layoutRaw = typeof raw.layout === 'string' ? raw.layout : 'full';
  const layout: ProgramSurfaceModuleLayout = LAYOUT_SET.has(layoutRaw)
    ? (layoutRaw as ProgramSurfaceModuleLayout)
    : 'full';

  const visibilityRaw = typeof raw.visibility === 'string' ? raw.visibility : 'staff';
  const visibility: ProgramSurfaceModuleVisibility = VISIBILITY_SET.has(visibilityRaw)
    ? (visibilityRaw as ProgramSurfaceModuleVisibility)
    : 'staff';

  const config = isPlainObject(raw.config) ? raw.config : {};

  if (!id || !title) {
    return { module: null, issues, droppedType: typeRaw };
  }

  return {
    module: {
      id,
      type: typeRaw as ProgramSurfaceModuleType,
      title,
      layout,
      config,
      visibility,
    },
    issues,
    droppedType: null,
  };
}

export function parseProgramSurfaceV1(raw: unknown): ParseProgramSurfaceResult {
  const issues: string[] = [];
  const droppedModuleTypes: string[] = [];

  if (!isPlainObject(raw)) {
    issues.push('Program surface root must be an object.');
    return { ok: false, surface: null, issues, droppedModuleTypes };
  }

  const version =
    typeof raw.surfaceVersion === 'number' ? raw.surfaceVersion : Number(raw.surfaceVersion);
  if (version !== PROGRAM_SURFACE_VERSION) {
    issues.push(`surfaceVersion must be ${PROGRAM_SURFACE_VERSION}.`);
    return { ok: false, surface: null, issues, droppedModuleTypes };
  }

  const modulesRaw = Array.isArray(raw.modules) ? raw.modules : [];
  const modules: ProgramSurfaceModuleV1[] = [];
  for (const [index, entry] of modulesRaw.slice(0, PROGRAM_SURFACE_MAX_MODULES).entries()) {
    const parsed = parseModule(entry, index);
    issues.push(...parsed.issues);
    if (parsed.droppedType) droppedModuleTypes.push(parsed.droppedType);
    if (parsed.module) modules.push(parsed.module);
  }

  if (modules.length === 0) {
    issues.push('At least one valid module is required.');
    return { ok: false, surface: null, issues, droppedModuleTypes };
  }

  const headline = typeof raw.headline === 'string' ? raw.headline.trim() : undefined;

  let generatedFrom: ProgramSurfaceV1['generatedFrom'];
  if (isPlainObject(raw.generatedFrom)) {
    const gf = raw.generatedFrom;
    generatedFrom = {
      creationSessionHash:
        typeof gf.creationSessionHash === 'string' ? gf.creationSessionHash : undefined,
      philTurnId: typeof gf.philTurnId === 'string' ? gf.philTurnId : undefined,
    };
  }

  return {
    ok: true,
    surface: {
      surfaceVersion: PROGRAM_SURFACE_VERSION,
      headline: headline || undefined,
      modules,
      generatedFrom,
    },
    issues,
    droppedModuleTypes,
  };
}
