import { describe, expect, it } from 'vitest';
import { proposeProgramIntakeTools, withProposedIntakeSurface } from './programIntakeSurface';

const FOOD_PAYLOAD: Record<string, unknown> = {
  name: 'Weekend Backpack Meals',
  description: 'Weekend meal backpacks packed by volunteers and delivered to three school sites.',
  category: 'food',
  status: 'planning',
  workspace_config: { creation_context: { source: 'phil_intake' }, icon: null, categories: [] },
};

describe('proposeProgramIntakeTools', () => {
  it('proposes the same tools the workspace proposer would, from staged fields', () => {
    const proposed = proposeProgramIntakeTools(FOOD_PAYLOAD);
    expect(proposed).not.toBeNull();
    // Keywords: meal/backpack -> inventory, volunteers -> shifts, sites -> field sites.
    expect(proposed!.titles).toContain('Inventory');
    expect(proposed!.titles).toContain('Volunteer shifts');
    expect(proposed!.titles).toContain('Field sites');
    expect(proposed!.rationale.length).toBe(proposed!.titles.length);
    // The surface it returns is already parsed: every module carries the full shape.
    for (const surfaceModule of proposed!.surface.modules) {
      expect(surfaceModule.id).toBeTruthy();
      expect(surfaceModule.visibility).toBe('staff');
    }
  });

  it('display equals write: two calls with the same payload propose the same tool list', () => {
    const first = proposeProgramIntakeTools(FOOD_PAYLOAD);
    const second = proposeProgramIntakeTools(FOOD_PAYLOAD);
    expect(first!.titles).toEqual(second!.titles);
    expect(first!.rationale).toEqual(second!.rationale);
  });

  it('reads the staged sourceText when present (forward compatibility with the edge field)', () => {
    const proposed = proposeProgramIntakeTools({
      name: 'Rides',
      sourceText: 'Volunteer drivers cover pickup routes across the county.',
    });
    expect(proposed!.titles).toContain('Volunteer shifts');
    expect(proposed!.titles).toContain('Field sites');
  });

  it('a payload with no matching signal still proposes the quick-links starter', () => {
    const proposed = proposeProgramIntakeTools({ name: 'Untitled effort' });
    expect(proposed).not.toBeNull();
    expect(proposed!.surface.modules.map((m) => m.type)).toEqual(['quick_links']);
  });
});

describe('withProposedIntakeSurface', () => {
  it('attaches the validated surface and preserves existing workspace_config keys', () => {
    const merged = withProposedIntakeSurface(FOOD_PAYLOAD);
    const cfg = merged.workspace_config as Record<string, unknown>;
    expect(cfg.creation_context).toEqual({ source: 'phil_intake' });
    const surface = cfg.program_surface_v1 as { surfaceVersion: number; modules: unknown[] };
    expect(surface.surfaceVersion).toBe(1);
    expect(surface.modules.length).toBeGreaterThan(0);
    // The staged payload itself is not mutated.
    expect(
      (FOOD_PAYLOAD.workspace_config as Record<string, unknown>).program_surface_v1,
    ).toBeUndefined();
  });
});
