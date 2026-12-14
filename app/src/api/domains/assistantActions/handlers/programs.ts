import { grantsApi } from '../../grants';
import { programsApi } from '../../programs';
import { formatEmptyState } from '../../assistantActionGuidance';
import { resolveProgramUpsertPayload } from './programCreatePayload';
import {
  appendModuleToSurface,
  createProgramSurfaceModule,
  parseProgramSurfaceFromWorkspaceConfig,
  parseProgramSurfaceV1,
  PROGRAM_SURFACE_MAX_MODULES,
  PROGRAM_SURFACE_MODULE_TYPES,
  type ProgramSurfaceModuleType,
} from '@lib/programSurfaceV1';
import type { AssistantActionHandler, AssistantActionPayload } from '../../assistantActionsTypes';

// eslint-disable-next-line no-restricted-syntax -- Code splitting keeps Phil edit handlers out of eager api.js; they run only after a person approves the card.
const edit = () => import('./programEdits');

/** The program edits Phil stages (programEdits/index.ts); each loads its module on first run. */
const PROGRAM_EDIT_NAMES = [
  'program_update',
  'program_set_status',
  'program_budget_line_add',
  'program_budget_line_update',
  'program_enroll_person',
  'program_record_service',
] as const;

const programEditHandlers: Record<string, AssistantActionHandler> = Object.fromEntries(
  PROGRAM_EDIT_NAMES.map((name): [string, AssistantActionHandler] => [
    name,
    async (payload, nonprofitId) => (await edit()).programEditHandlers[name](payload, nonprofitId),
  ]),
);

/** Ensure clients can reliably read `{ id }` from program-create outputs (handles nested `{ program }`). */
function normalizeProgramCreateDataPayload(data: unknown): unknown {
  if (!data || typeof data !== 'object') return data;
  const root = data as Record<string, unknown>;
  const top = typeof root.id === 'string' && root.id.trim() ? root.id.trim() : null;
  const nested = root.program;
  if (
    !top &&
    nested &&
    typeof nested === 'object' &&
    !Array.isArray(nested) &&
    typeof (nested as { id?: unknown }).id === 'string' &&
    (nested as { id: string }).id.trim().length > 0
  ) {
    const pid = (nested as { id: string }).id.trim();
    return { ...root, id: pid, program: nested };
  }
  return root;
}

type ProgramGoalsQuery = {
  select: (columns: string) => {
    eq: (
      column: string,
      value: string,
    ) => {
      order: (column: string, options: { ascending: boolean }) => unknown;
    };
  };
};

const textValue = (payload: AssistantActionPayload, key: string): string => {
  const value = payload[key];
  return typeof value === 'string' ? value.trim() : '';
};

const objectValue = (payload: AssistantActionPayload, key: string): Record<string, unknown> => {
  const value = payload[key];
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
};

const nestedObject = (source: Record<string, unknown>, key: string): Record<string, unknown> => {
  const value = source[key];
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
};

const nestedText = (source: Record<string, unknown>, key: string): string => {
  const value = source[key];
  return typeof value === 'string' ? value.trim() : '';
};

const nestedNumber = (source: Record<string, unknown>, key: string): number | null => {
  const value = source[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
};

function buildStructuredProgramData(payload: AssistantActionPayload) {
  const details = objectValue(payload, 'programDetails');
  const basics = nestedObject(details, 'basics');
  const beneficiaries = nestedObject(details, 'beneficiaries');
  const funding = nestedObject(details, 'funding');
  const expenses = nestedObject(details, 'expenses');
  const staffing = nestedObject(details, 'staffing');
  const outcomes = nestedObject(details, 'outcomes');
  const name = textValue(payload, 'name') || nestedText(basics, 'name') || 'Untitled Program';
  const summary = textValue(payload, 'summary') || textValue(payload, 'description');
  const totalExpense = [
    'staff',
    'contractors',
    'supplies',
    'facility',
    'transportation',
    'technology',
  ].reduce((sum, key) => sum + (nestedNumber(expenses, key) ?? 0), 0);

  return {
    name,
    description: summary || nestedText(beneficiaries, 'needStatement') || '',
    status: textValue(payload, 'status') || 'planning',
    campaign_id: textValue(payload, 'campaignId') || null,
    category: nestedText(basics, 'category') || null,
    location: nestedText(basics, 'location') || null,
    frequency: nestedText(basics, 'cadence') || null,
    start_date: nestedText(basics, 'startDate') || null,
    beneficiaries_served: nestedNumber(beneficiaries, 'estimatedServed'),
    budget: totalExpense > 0 ? totalExpense : nestedNumber(funding, 'expectedRevenue'),
    staff_count: nestedNumber(staffing, 'staffCount'),
    assigned_staff: nestedText(staffing, 'owner')
      ? { owner: nestedText(staffing, 'owner'), source: 'phil_work_builder' }
      : null,
    kpis:
      Object.keys(details).length > 0
        ? {
            source: 'phil_work_builder',
            schemaVersion: 1,
            beneficiaries,
            funding,
            expenses,
            staffing,
            outcomes,
            sourceDocuments: nestedObject(details, 'sourceDocuments'),
          }
        : null,
  };
}

export const programHandlers: Record<string, AssistantActionHandler> = {
  /** Program edits Phil stages and a person approves (see programEdits/index.ts). */
  ...programEditHandlers,

  'program-create': async (payload, nonprofitId) => {
    const resolved = await resolveProgramUpsertPayload(payload, nonprofitId);
    if (resolved.ok === false) {
      return {
        success: false,
        data: null,
        message: resolved.message,
      };
    }

    const fallback = buildStructuredProgramData(payload);
    const merged = { ...resolved.data };
    merged.beneficiaries_served =
      merged.beneficiaries_served ?? fallback.beneficiaries_served ?? null;
    merged.staff_count = merged.staff_count ?? fallback.staff_count ?? null;
    merged.assigned_staff = merged.assigned_staff ?? fallback.assigned_staff ?? null;
    merged.budget = merged.budget ?? fallback.budget ?? null;
    if (!(merged.kpis && typeof merged.kpis === 'object')) {
      if (fallback.kpis) merged.kpis = fallback.kpis;
    }

    const result = await programsApi.create(nonprofitId, {
      ...merged,
      link_event_ids: resolved.linkEventIds,
    });
    const displayName =
      typeof merged.name === 'string' && merged.name.trim()
        ? merged.name
        : fallback.name || 'program';
    return {
      success: !result.error,
      data: normalizeProgramCreateDataPayload(result.data),
      message: result.error
        ? `Could not create program: ${result.error.message}`
        : `Program **"${displayName}"** created in the workspace.`,
    };
  },

  /**
   * Approve-time apply for a staged `surface_edit`: append ONE closed-set
   * module to the program's `program_surface_v1`. The module is rebuilt through
   * `createProgramSurfaceModule` and the whole surface revalidated through
   * `parseProgramSurfaceV1` before the write, so nothing outside the closed set
   * and nothing malformed can reach `workspace_config`. The write goes through
   * the same authenticated manage-programs door as every program update.
   */
  'program-surface-edit': async (payload, nonprofitId) => {
    const programId = textValue(payload, 'programId');
    const moduleSpec = objectValue(payload, 'module');
    const rawType = typeof moduleSpec.type === 'string' ? moduleSpec.type : '';
    const title = typeof moduleSpec.title === 'string' ? moduleSpec.title.trim() : '';
    if (!programId) {
      return { success: false, data: null, message: 'programId is required.' };
    }
    if (!(PROGRAM_SURFACE_MODULE_TYPES as readonly string[]).includes(rawType)) {
      return {
        success: false,
        data: null,
        message: 'That tool kind is not in the program toolset. Nothing was changed.',
      };
    }
    const type = rawType as ProgramSurfaceModuleType;

    const listed = await programsApi.list(nonprofitId);
    const rows = Array.isArray(listed.data) ? (listed.data as Array<Record<string, unknown>>) : [];
    const row = rows.find((r) => String(r.id ?? '') === programId);
    if (listed.error || !row) {
      return {
        success: false,
        data: null,
        message: 'That program could not be loaded. Nothing was changed.',
      };
    }

    const workspaceConfig =
      row.workspace_config && typeof row.workspace_config === 'object'
        ? (row.workspace_config as Record<string, unknown>)
        : {};
    const existing = parseProgramSurfaceFromWorkspaceConfig(workspaceConfig).surface;
    if (existing && existing.modules.length >= PROGRAM_SURFACE_MAX_MODULES) {
      return {
        success: false,
        data: null,
        message: `This program already carries ${PROGRAM_SURFACE_MAX_MODULES} tools. Remove one before adding another.`,
      };
    }

    const surfaceModule = createProgramSurfaceModule(type, title, crypto.randomUUID());
    const appended = appendModuleToSurface(existing, surfaceModule);
    const checked = parseProgramSurfaceV1(appended);
    if (!checked.ok || !checked.surface) {
      return {
        success: false,
        data: null,
        message: 'The updated toolset did not validate. Nothing was changed.',
      };
    }

    const result = await programsApi.update(nonprofitId, programId, {
      workspace_config: { ...workspaceConfig, program_surface_v1: checked.surface },
    });
    return {
      success: !result.error,
      data: result.error ? null : { programId, moduleId: surfaceModule.id },
      message: result.error
        ? `Could not add the tool: ${result.error.message}`
        : `**${surfaceModule.title}** added to this program's home.`,
    };
  },

  'program-list': async (_payload, nonprofitId) => {
    const result = await grantsApi.queryGoals((q: ProgramGoalsQuery) =>
      q.select('*').eq('nonprofit_id', nonprofitId).order('created_at', { ascending: false }),
    );
    const items = result.data || [];
    if (result.error) {
      return { success: false, data: [], message: 'Could not retrieve program data.' };
    }
    if (items.length === 0) {
      return { success: true, data: [], message: formatEmptyState('programs'), isEmpty: true };
    }
    return {
      success: true,
      data: items,
      message: `**${items.length}** program goals tracked.`,
    };
  },

  'program-artifact-approve': async (payload, nonprofitId) => {
    const artifactId = textValue(payload, 'artifactId');
    const nextState = textValue(payload, 'lifecycle_state') || 'in_review';
    if (!artifactId) {
      return { success: false, data: null, message: 'artifactId is required.' };
    }
    const result = await programsApi.updateArtifact(nonprofitId, artifactId, {
      lifecycle_state: nextState,
    });
    return {
      success: !result.error,
      data: result.data,
      message: result.error
        ? `Could not update artifact: ${result.error.message}`
        : `Artifact moved to **${nextState.replace(/_/g, ' ')}**.`,
    };
  },

  'program-artifact-publish': async (payload, nonprofitId) => {
    const artifactId = textValue(payload, 'artifactId');
    if (!artifactId) {
      return { success: false, data: null, message: 'artifactId is required.' };
    }
    const approved = await programsApi.updateArtifact(nonprofitId, artifactId, {
      lifecycle_state: 'approved',
    });
    if (approved.error) {
      return { success: false, data: null, message: approved.error.message };
    }
    const published = await programsApi.updateArtifact(nonprofitId, artifactId, {
      lifecycle_state: 'published',
      visibility: textValue(payload, 'visibility') || 'public',
    });
    return {
      success: !published.error,
      data: published.data,
      message: published.error
        ? `Could not publish: ${published.error.message}`
        : 'Artifact published. Phil never publishes without human approval.',
    };
  },
};
