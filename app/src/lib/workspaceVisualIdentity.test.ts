import { describe, expect, it } from 'vitest';
import {
  WORKSPACE_COLOR_OPTIONS,
  WORKSPACE_ICON_OPTIONS,
  customWorkspacePageVars,
  customWorkspaceRailVars,
  inferWorkspaceVisualIdentity,
  previewStarterWidgetTitles,
  workspaceColorById,
  workspaceIconById,
} from './workspaceVisualIdentity';

describe('workspaceVisualIdentity', () => {
  it('infers domain-appropriate icons and colors from workspace names', () => {
    expect(inferWorkspaceVisualIdentity({ name: 'Case Management' })).toMatchObject({
      iconId: 'cases',
      colorId: 'cases',
    });
    expect(inferWorkspaceVisualIdentity({ name: 'Food Pantry' })).toMatchObject({
      iconId: 'pantry',
      colorId: 'emerald',
    });
    expect(inferWorkspaceVisualIdentity({ name: 'Federal Grant Reporting' })).toMatchObject({
      iconId: 'grants',
      colorId: 'grants',
    });
    expect(inferWorkspaceVisualIdentity({ name: 'Major Donor Stewardship' })).toMatchObject({
      iconId: 'donors',
      colorId: 'donors',
    });
    expect(inferWorkspaceVisualIdentity({ name: 'Cash & Operating Budget' })).toMatchObject({
      iconId: 'finances',
      colorId: 'finances',
    });
    expect(inferWorkspaceVisualIdentity({ name: 'Spring Benefit Gala' })).toMatchObject({
      iconId: 'events',
      colorId: 'events',
    });
  });

  it('uses nonprofit mission/category context for generic workspace names and honors explicit overrides', () => {
    const fromOrg = inferWorkspaceVisualIdentity({
      name: 'Eastside Operations',
      orgName: 'Harbor Housing Coalition',
      orgMission: 'Preventing eviction and supporting shelter residents across LA.',
    });
    expect(fromOrg.iconId).toBe('housing');
    expect(WORKSPACE_COLOR_OPTIONS.some((c) => c.id === fromOrg.colorId)).toBe(true);

    const overridden = inferWorkspaceVisualIdentity(
      { name: 'Case Management' },
      { iconId: 'arts', colorId: 'donors' },
    );
    expect(overridden.iconId).toBe('arts');
    expect(overridden.colorId).toBe('donors');
  });

  it('produces valid morning and evening CSS variables and safe fallbacks for unknown ids', () => {
    expect(workspaceColorById('unknown-color').id).toBe('programs');
    expect(workspaceIconById('unknown-icon').id).toBe('general');
    expect(WORKSPACE_ICON_OPTIONS.length).toBeGreaterThanOrEqual(20);

    const morningRail = customWorkspaceRailVars('cases', false) as Record<string, string>;
    const eveningRail = customWorkspaceRailVars('cases', true) as Record<string, string>;
    expect(morningRail['--v8r-accent']).toBe('#2563eb');
    expect(morningRail['--v8r-accent-deep']).toBe('#1d4ed8');
    expect(eveningRail['--v8r-accent']).toBe('#60a5fa');

    const pageVars = customWorkspacePageVars('donors', false) as Record<string, string>;
    expect(pageVars['--wg-accent']).toBe('#db2777');
    expect(pageVars['--cw-page-accent']).toBe('#db2777');
    expect(pageVars['--ml-workspace-accent']).toBe('#db2777');

    expect(previewStarterWidgetTitles({ name: 'Grant Compliance' })).toContain('Deadlines');
    expect(previewStarterWidgetTitles({ name: 'Major Donors' })).toContain('Today');
  });
});
