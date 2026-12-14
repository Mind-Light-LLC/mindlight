import { describe, expect, it } from 'vitest';
import { PROGRAM_TEMPLATES } from '../../../templates';
import { BLUEPRINT_CADENCES, BLUEPRINT_OPTIONS } from './templatesBlueprintCatalog';

describe('templatesBlueprintCatalog', () => {
  it('defines all five configurator blueprints mapped to valid catalog template seeds', () => {
    expect(BLUEPRINT_OPTIONS.map((b) => b.label)).toEqual([
      'Youth Arts',
      'Food Pantry',
      'Case Management',
      'Housing Support',
      'Community Clinic',
    ]);
    expect(BLUEPRINT_CADENCES).toContain('Weekly');
    const catalogIds = new Set(PROGRAM_TEMPLATES.map((t) => t.id));
    for (const option of BLUEPRINT_OPTIONS) {
      expect(catalogIds.has(option.catalogTemplateId)).toBe(true);
      expect(option.kpis.length).toBeGreaterThanOrEqual(3);
      expect(option.milestones.length).toBeGreaterThanOrEqual(4);
    }
  });
});
