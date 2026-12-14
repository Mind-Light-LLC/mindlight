/**
 * ProgramSurface v1 — declarative program home modules in workspace_config.
 * Keep field list aligned with `supabase/functions/_shared/programSurfaceV1.ts`.
 */

export const PROGRAM_SURFACE_VERSION = 1 as const;
export const PROGRAM_SURFACE_MAX_MODULES = 8;

export const PROGRAM_SURFACE_MODULE_TYPES = [
  'inventory_catalog',
  'field_sites',
  'volunteer_shifts',
  'kpi_strip',
  'quick_links',
  // Added 2026-10-06: staged work, and notes only some may read. The notes
  // rows live in program_surface_notes, which nothing server-side reads.
  'staged_records',
  'confidential_notes',
] as const;

export type ProgramSurfaceModuleType = (typeof PROGRAM_SURFACE_MODULE_TYPES)[number];

export type ProgramSurfaceModuleLayout = 'full' | 'half';
export type ProgramSurfaceModuleVisibility = 'staff' | 'volunteer' | 'both';

/** Who is looking at a surface. Every current caller is 'staff'. */
export type ProgramSurfaceViewerRole = 'staff' | 'volunteer';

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
  if (!LAYOUT_SET.has(layoutRaw)) {
    issues.push(`Module ${index + 1} (${typeRaw}) has invalid layout; using full.`);
  }

  const visibilityRaw = typeof raw.visibility === 'string' ? raw.visibility : 'staff';
  const visibility: ProgramSurfaceModuleVisibility = VISIBILITY_SET.has(visibilityRaw)
    ? (visibilityRaw as ProgramSurfaceModuleVisibility)
    : 'staff';
  if (!VISIBILITY_SET.has(visibilityRaw)) {
    issues.push(`Module ${index + 1} (${typeRaw}) has invalid visibility; using staff.`);
  }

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
  if (!Array.isArray(raw.modules)) {
    issues.push('modules must be an array.');
  }
  if (modulesRaw.length > PROGRAM_SURFACE_MAX_MODULES) {
    issues.push(
      `Surface has ${modulesRaw.length} modules; only the first ${PROGRAM_SURFACE_MAX_MODULES} are kept.`,
    );
  }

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

export function parseProgramSurfaceFromWorkspaceConfig(
  cfg: Record<string, unknown> | null | undefined,
): ParseProgramSurfaceResult {
  if (!cfg || !isPlainObject(cfg)) {
    return {
      ok: false,
      surface: null,
      issues: ['workspace_config is missing.'],
      droppedModuleTypes: [],
    };
  }
  return parseProgramSurfaceV1(cfg.program_surface_v1);
}

/**
 * Program surfaces are live by default for every org member. Set
 * VITE_PROGRAM_SURFACES=0 to build with the surface system dark (the
 * pre-launch state); any other value, including unset, renders it.
 */
export function isProgramSurfacesEnabled(): boolean {
  return import.meta.env.VITE_PROGRAM_SURFACES !== '0';
}

/**
 * The modules a given viewer may see. `both` shows to everyone; otherwise the
 * module's audience must equal the viewer's role.
 *
 * Every module is currently created with `visibility: 'staff'` and every caller
 * passes `'staff'`, so today this filter returns the full list. It exists so
 * `visibility` has ONE enforcement point with settled semantics BEFORE the
 * volunteer share surface is built on it. A field that reads like a permission
 * boundary must not be inert: without this, "volunteer only" would look like it
 * hid a module from staff and would hide nothing.
 */
export function modulesVisibleTo(
  surface: ProgramSurfaceV1,
  viewer: ProgramSurfaceViewerRole,
): ProgramSurfaceModuleV1[] {
  return surface.modules.filter(
    (entry) => entry.visibility === 'both' || entry.visibility === viewer,
  );
}

/** Human labels for each module type (picker + default titles). */
export const PROGRAM_SURFACE_MODULE_LABELS: Record<ProgramSurfaceModuleType, string> = {
  inventory_catalog: 'Inventory',
  field_sites: 'Field sites',
  volunteer_shifts: 'Volunteer shifts',
  kpi_strip: 'KPI strip',
  quick_links: 'Quick links',
  staged_records: 'Staged records',
  confidential_notes: 'Confidential notes',
};

export function defaultModuleTitle(type: ProgramSurfaceModuleType): string {
  return PROGRAM_SURFACE_MODULE_LABELS[type] ?? 'Tool';
}

/** Starter config for a freshly created module of each type. */
export function defaultModuleConfig(type: ProgramSurfaceModuleType): Record<string, unknown> {
  switch (type) {
    case 'inventory_catalog':
      return { directions: ['inbound', 'outbound'], unitLabel: 'items' };
    case 'kpi_strip':
      return { metricIds: [] };
    case 'quick_links':
      return { links: [] };
    case 'staged_records':
      return {
        stages: [
          { id: 'open', label: 'Open' },
          { id: 'in_progress', label: 'In progress' },
          { id: 'done', label: 'Done', terminal: true },
        ],
        rowNoun: 'Item',
        ownerLabel: 'Owner',
      };
    case 'confidential_notes':
      // `for` names the staged-records module the notes attach to; the
      // proposer fills it when it composes both on one surface.
      return { for: '' };
    default:
      return {};
  }
}

/**
 * Build one module for a surface. `id` is supplied by the caller (a uuid) so
 * this stays pure and testable; the title falls back to the type's label.
 */
export function createProgramSurfaceModule(
  type: ProgramSurfaceModuleType,
  title: string,
  id: string,
): ProgramSurfaceModuleV1 {
  return {
    id,
    type,
    title: title.trim() || defaultModuleTitle(type),
    layout: 'full',
    config: defaultModuleConfig(type),
    visibility: 'staff',
  };
}

/**
 * Append a module to a surface, creating the surface if none exists. Caps at
 * PROGRAM_SURFACE_MAX_MODULES (extra modules are dropped, matching the parser).
 */
export function appendModuleToSurface(
  existing: ProgramSurfaceV1 | null,
  module: ProgramSurfaceModuleV1,
): ProgramSurfaceV1 {
  const base: ProgramSurfaceV1 = existing ?? {
    surfaceVersion: PROGRAM_SURFACE_VERSION,
    modules: [],
  };
  return {
    ...base,
    surfaceVersion: PROGRAM_SURFACE_VERSION,
    modules: [...base.modules, module].slice(0, PROGRAM_SURFACE_MAX_MODULES),
  };
}
