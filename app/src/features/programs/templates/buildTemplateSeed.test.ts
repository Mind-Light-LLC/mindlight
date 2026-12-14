import { describe, expect, it } from 'vitest';
import { parseProgramSurfaceFromWorkspaceConfig } from '@/lib/programSurfaceV1';
import { PROGRAM_TEMPLATES } from './catalog';
import { buildTemplateSeed } from './buildTemplateSeed';
import { mapPhilProgramSeedToWizardForm } from '../ProgramWizard/utils/mapPhilProgramSeedToWizardForm';

const ids = () => {
  let n = 0;
  return () => `mod-${(n += 1)}`;
};

describe('buildTemplateSeed', () => {
  it('produces a workspace_config whose surface parses as ProgramSurface v1', () => {
    for (const template of PROGRAM_TEMPLATES) {
      const { workspaceConfig } = buildTemplateSeed(template, ids());
      const parsed = parseProgramSurfaceFromWorkspaceConfig(workspaceConfig);
      expect(parsed.ok, `${template.id} surface should parse`).toBe(true);
      expect(parsed.surface?.modules).toHaveLength(template.modules.length);
      expect(parsed.surface?.headline).toBe(template.headline);
    }
  });

  it('mints a unique id per module', () => {
    const { workspaceConfig } = buildTemplateSeed(PROGRAM_TEMPLATES[0], ids());
    const parsed = parseProgramSurfaceFromWorkspaceConfig(workspaceConfig);
    const moduleIds = (parsed.surface?.modules ?? []).map((m) => m.id);
    expect(new Set(moduleIds).size).toBe(moduleIds.length);
  });

  it('records the template it was created from', () => {
    const { workspaceConfig } = buildTemplateSeed(PROGRAM_TEMPLATES[0], ids());
    expect(workspaceConfig.created_from_template).toBe(PROGRAM_TEMPLATES[0].id);
  });

  it('writes program_spec_v1 in the snake_case shape the spine reads', () => {
    for (const template of PROGRAM_TEMPLATES) {
      const { workspaceConfig } = buildTemplateSeed(template, ids());
      expect(workspaceConfig.program_spec_v1, `${template.id} should carry a spec`).toEqual({
        problem_statement: template.problemStatement,
        population_served: template.populationServed,
        delivery_phases: template.deliveryPhases,
      });
    }
  });

  it('seeds the wizard form with spec, phases, and outcome targets', () => {
    const template = PROGRAM_TEMPLATES[0];
    const { seedProgram } = buildTemplateSeed(template, ids());
    const form = mapPhilProgramSeedToWizardForm(seedProgram);

    expect(form.name).toBe(template.suggestedName);
    expect(form.category).toBe(template.category);
    expect(form.frequency).toBe(template.frequency);
    expect(form.problem_statement).toBe(template.problemStatement);
    expect(form.population_served).toBe(template.populationServed);
    expect(form.delivery_phases).toEqual(template.deliveryPhases);
    expect(form.kpi_rows.map((r) => r.metricLabel)).toEqual(template.outcomes.map((o) => o.metric));
    expect(form.kpi_rows[0].targetValue).toBe(template.outcomes[0].target);
  });
});

describe('template catalog', () => {
  it('has unique ids and at least one module each', () => {
    const seen = new Set<string>();
    for (const template of PROGRAM_TEMPLATES) {
      expect(seen.has(template.id)).toBe(false);
      seen.add(template.id);
      expect(template.modules.length).toBeGreaterThan(0);
      expect(template.outcomes.length).toBeGreaterThan(0);
    }
  });
});
