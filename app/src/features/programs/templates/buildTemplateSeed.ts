import {
  PROGRAM_SURFACE_MAX_MODULES,
  PROGRAM_SURFACE_VERSION,
  defaultModuleConfig,
  type ProgramSurfaceV1,
} from '@/lib/programSurfaceV1';
import type { ProgramSpecV1 } from '../ProgramWizard/types/programSpec';
import type { ProgramTemplate } from './types';

export type TemplateSeed = {
  /** Phil-draft-shaped seed the program wizard already knows how to hydrate. */
  seedProgram: Record<string, unknown>;
  /** Seeded workspace_config carrying the prebuilt program surface. */
  workspaceConfig: Record<string, unknown>;
};

/** The surface a template produces, with ids minted by `makeId`. */
export function buildTemplateSurface(
  template: ProgramTemplate,
  makeId: () => string,
): ProgramSurfaceV1 {
  return {
    surfaceVersion: PROGRAM_SURFACE_VERSION,
    headline: template.headline,
    modules: template.modules.slice(0, PROGRAM_SURFACE_MAX_MODULES).map((module) => ({
      id: makeId(),
      type: module.type,
      title: module.title,
      layout: module.layout ?? 'full',
      config: { ...defaultModuleConfig(module.type), ...(module.config ?? {}) },
      visibility: 'staff' as const,
    })),
  };
}

/**
 * Map a template into what the program wizard needs to open pre-filled: a seed
 * record (spec fields + outcome targets) and a workspace_config that already
 * carries the generated surface, so the program home renders on first save.
 *
 * `makeId` is injected so this stays pure and testable.
 */
export function buildTemplateSeed(
  template: ProgramTemplate,
  makeId: () => string = () => crypto.randomUUID(),
): TemplateSeed {
  const seedProgram: Record<string, unknown> = {
    name: template.suggestedName,
    description: template.tagline,
    status: 'planning',
    programSpec: {
      name: template.suggestedName,
      description: template.tagline,
      category: template.category,
      frequency: template.frequency,
      problemStatement: template.problemStatement,
      populationServed: template.populationServed,
      deliveryPhases: template.deliveryPhases,
      kpiTargets: template.outcomes,
    },
    color: template.color,
    templateId: template.id,
  };

  // Snake_case keys are the contract: buildProgramSpineFromRow's wizardSpec
  // fallback and parseProgramSpecRaw both read workspace_config.program_spec_v1
  // in this exact shape, so the spine's profile fields are real on first save.
  const programSpecV1: ProgramSpecV1 = {
    problem_statement: template.problemStatement,
    population_served: template.populationServed,
    delivery_phases: template.deliveryPhases,
  };

  return {
    seedProgram,
    workspaceConfig: {
      program_surface_v1: buildTemplateSurface(template, makeId),
      program_spec_v1: programSpecV1,
      created_from_template: template.id,
    },
  };
}
