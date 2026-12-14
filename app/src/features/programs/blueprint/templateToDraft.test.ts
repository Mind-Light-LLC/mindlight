import { describe, expect, it } from 'vitest';
import { buildProgramSpineFromRow, spineCompletenessScore } from '@/lib/programSpineV1';
import { templateToDraft } from './templateToDraft';
import { toCreateData } from './programDraftContract';
import { PROGRAM_TEMPLATES } from '../templates';

describe('templateToDraft', () => {
  it('maps a real PROGRAM_TEMPLATES entry to a draft', () => {
    const template = PROGRAM_TEMPLATES.find((t) => t.id === 'food-pantry');
    expect(template).toBeDefined();
    const draft = templateToDraft(template!);

    expect(draft.name).toBe(template!.suggestedName);
    expect(draft.description).toBe(template!.tagline);
    expect(draft.category).toBe(template!.category);
    expect(draft.frequency).toBe(template!.frequency);
    expect(draft.color).toBe(template!.color);
    expect(draft.status).toBe('planning');
    expect(draft.blueprintId).toBe(template!.id);
    expect(draft.drivers).toEqual([]);
  });

  it('carries the workspace config seed from buildTemplateSeed', () => {
    const template = PROGRAM_TEMPLATES[0];
    const draft = templateToDraft(template);
    expect(draft.workspaceConfigSeed).not.toBeNull();
    const seed = draft.workspaceConfigSeed as Record<string, unknown>;
    expect(seed.created_from_template).toBe(template.id);
    expect(seed).toHaveProperty('program_surface_v1');
  });

  it('maps every template without throwing', () => {
    for (const template of PROGRAM_TEMPLATES) {
      const draft = templateToDraft(template);
      expect(draft.blueprintId).toBe(template.id);
      expect(typeof draft.name).toBe('string');
    }
  });

  it('carries outcome targets as kpis without sharing catalog references', () => {
    const template = PROGRAM_TEMPLATES.find((t) => t.id === 'food-pantry')!;
    const draft = templateToDraft(template);
    const kpis = draft.kpis as { targets: Array<{ metric: string; target: string }> };
    expect(kpis.targets).toEqual(template.outcomes);
    expect(kpis.targets[0]).not.toBe(template.outcomes[0]);
  });

  it('spine derives outcomes and profile from a template-created row', () => {
    const template = PROGRAM_TEMPLATES.find((t) => t.id === 'food-pantry')!;
    const data = toCreateData(templateToDraft(template));

    // The row exactly as the manage-programs create branch would persist it:
    // kpis and workspace_config are whitelisted columns, passed through as-is.
    const spine = buildProgramSpineFromRow({
      id: 'program-1',
      nonprofit_id: 'org-1',
      name: data.name as string,
      description: data.description as string,
      budget: null,
      beneficiaries_served: null,
      campaign_id: null,
      kpis: data.kpis,
      workspace_config: data.workspace_config,
    });

    expect(spine.outcomes.kpis.map((k) => k.metric)).toEqual(
      template.outcomes.map((o) => o.metric),
    );
    expect(spine.outcomes.kpis[0].target).toBe(template.outcomes[0].target);
    expect(spine.profile.population).toBe(template.populationServed);
    expect(spine.profile.problemStatement).toBe(template.problemStatement);

    // Name, population, problem statement, and outcomes are real on first save,
    // so a fresh clone scores 4 of the 7 completeness checks instead of 1.
    const { percent, missing } = spineCompletenessScore(spine);
    expect(percent).toBeGreaterThanOrEqual(57);
    expect(missing).not.toContain('Outcomes & KPIs');
    expect(missing).not.toContain('Population served');
    expect(missing).not.toContain('Problem statement');
  });
});
