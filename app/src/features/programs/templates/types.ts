import type { ProgramSurfaceModuleType } from '@/lib/programSurfaceV1';

/** Filter keys for the template bank's category bar. */
export const TEMPLATE_USE_CASES = [
  'food',
  'health',
  'housing',
  'youth',
  'workforce',
  'arts',
  'mobility',
  'newcomers',
  'emergency',
] as const;

export type TemplateUseCase = (typeof TEMPLATE_USE_CASES)[number];

export const TEMPLATE_USE_CASE_LABELS: Record<TemplateUseCase, string> = {
  food: 'Food security',
  health: 'Health',
  housing: 'Housing',
  youth: 'Youth',
  workforce: 'Workforce',
  arts: 'Arts',
  mobility: 'Transportation',
  newcomers: 'Newcomers',
  emergency: 'Emergency',
};

/** A surface module a template pre-builds. Ids are minted at clone time. */
export type ProgramTemplateModule = {
  type: ProgramSurfaceModuleType;
  title: string;
  layout?: 'full' | 'half';
  config?: Record<string, unknown>;
};

/**
 * One entry in the template bank. Everything here is static seed content: no
 * org data, no PII. Cloning maps it into the program wizard plus a
 * `program_surface_v1` surface so the generated home renders from the moment
 * the program is saved.
 */
export type ProgramTemplate = {
  id: string;
  /** Display title in the gallery. */
  title: string;
  /** Suggested program name once cloned (the org renames freely). */
  suggestedName: string;
  useCase: TemplateUseCase;
  tagline: string;
  /** Wizard category enum value (CATEGORY_OPTIONS). */
  category: string;
  frequency: string;
  /** Gradient from the wizard COLORS list. */
  color: string;
  /** Headline rendered at the top of the generated program home. */
  headline: string;
  problemStatement: string;
  populationServed: string;
  deliveryPhases: string[];
  outcomes: Array<{ metric: string; target: string }>;
  modules: ProgramTemplateModule[];
};
