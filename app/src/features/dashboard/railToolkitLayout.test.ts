import { beforeEach, describe, expect, it } from 'vitest';
import {
  addCustomWorkspaceToToolkit,
  applyRailToolkitOrder,
  dropPillOnTargetInToolkit,
  emptyRailToolkitConfig,
  isCustomizedRailToolkit,
  loadRailToolkitConfig,
  movePillBetweenGroups,
  parseRailToolkitConfig,
  removeCustomWorkspaceFromToolkit,
  reorderPillInToolkit,
  resolveRailPillTargetTab,
  saveRailToolkitConfig,
  updateCustomWorkspaceInToolkit,
  type RailPillLike,
} from './railToolkitLayout';

const DEFAULT_PRIMARY: RailPillLike[] = [
  { id: 'home', label: 'Home', railGroup: 'primary', railOrder: 0 },
  { id: 'financials', label: 'Finances', railGroup: 'primary', railOrder: 1 },
  { id: 'donors', label: 'Donors', railGroup: 'primary', railOrder: 2 },
  { id: 'programs', label: 'Programs', railGroup: 'primary', railOrder: 3 },
  { id: 'grants', label: 'Grants', railGroup: 'primary', railOrder: 4 },
];

const DEFAULT_MORE: RailPillLike[] = [
  { id: 'campaigns', label: 'Campaigns' },
  { id: 'verification', label: 'Compliance' },
];

describe('railToolkitLayout', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('returns the default primary and more lists when no custom config exists', () => {
    const { primary, more } = applyRailToolkitOrder(
      DEFAULT_PRIMARY,
      DEFAULT_MORE,
      [],
      emptyRailToolkitConfig(),
    );
    expect(primary.map((p) => p.id)).toEqual([
      'home',
      'financials',
      'donors',
      'programs',
      'grants',
    ]);
    expect(more.map((p) => p.id)).toEqual(['campaigns', 'verification']);
  });

  it('moves pills between Primary toolkit and More while keeping Home pinned first', () => {
    const start = emptyRailToolkitConfig();
    const primaryIds = DEFAULT_PRIMARY.map((p) => p.id);
    const moreIds = DEFAULT_MORE.map((p) => p.id);

    // Demote 'programs' into More
    const afterDemote = movePillBetweenGroups(start, primaryIds, moreIds, 'programs', 'more');
    const step1 = applyRailToolkitOrder(DEFAULT_PRIMARY, DEFAULT_MORE, [], afterDemote);
    expect(step1.primary.map((p) => p.id)).toEqual(['home', 'financials', 'donors', 'grants']);
    expect(step1.more.map((p) => p.id)).toEqual(['campaigns', 'verification', 'programs']);

    // Promote 'campaigns' into Primary toolkit
    const afterPromote = movePillBetweenGroups(
      afterDemote,
      step1.primary.map((p) => p.id),
      step1.more.map((p) => p.id),
      'campaigns',
      'primary',
    );
    const step2 = applyRailToolkitOrder(DEFAULT_PRIMARY, DEFAULT_MORE, [], afterPromote);
    expect(step2.primary.map((p) => p.id)).toEqual([
      'home',
      'financials',
      'donors',
      'grants',
      'campaigns',
    ]);
    expect(step2.more.map((p) => p.id)).toEqual(['verification', 'programs']);

    // Attempting to move 'home' to More is ignored
    const afterHomeAttempt = movePillBetweenGroups(
      afterPromote,
      step2.primary.map((p) => p.id),
      step2.more.map((p) => p.id),
      'home',
      'more',
    );
    expect(afterHomeAttempt).toEqual(afterPromote);
  });

  it('reorders pills within Primary toolkit (without displacing Home) and within More', () => {
    const start = emptyRailToolkitConfig();
    const primaryIds = DEFAULT_PRIMARY.map((p) => p.id);
    const moreIds = DEFAULT_MORE.map((p) => p.id);

    // Move 'grants' up above 'programs'
    const movedUp = reorderPillInToolkit(start, primaryIds, moreIds, 'grants', 'up');
    const step1 = applyRailToolkitOrder(DEFAULT_PRIMARY, DEFAULT_MORE, [], movedUp);
    expect(step1.primary.map((p) => p.id)).toEqual([
      'home',
      'financials',
      'donors',
      'grants',
      'programs',
    ]);

    // Attempting to move 'financials' (index 1) up above 'home' (index 0) keeps it at index 1
    const blockedAboveHome = reorderPillInToolkit(
      movedUp,
      step1.primary.map((p) => p.id),
      step1.more.map((p) => p.id),
      'financials',
      'up',
    );
    expect(blockedAboveHome.primaryOrder).toEqual([
      'home',
      'financials',
      'donors',
      'grants',
      'programs',
    ]);

    // Move 'verification' up in More
    const movedMoreUp = reorderPillInToolkit(
      blockedAboveHome,
      step1.primary.map((p) => p.id),
      step1.more.map((p) => p.id),
      'verification',
      'up',
    );
    const step2 = applyRailToolkitOrder(DEFAULT_PRIMARY, DEFAULT_MORE, [], movedMoreUp);
    expect(step2.more.map((p) => p.id)).toEqual(['verification', 'campaigns']);
  });

  it('adds and removes custom workspaces in Primary toolkit or More and resolves their target tab', () => {
    const start = emptyRailToolkitConfig();
    const primaryIds = DEFAULT_PRIMARY.map((p) => p.id);
    const moreIds = DEFAULT_MORE.map((p) => p.id);

    const { config: withPantry, created } = addCustomWorkspaceToToolkit(
      start,
      primaryIds,
      moreIds,
      {
        label: 'Pantry Intake',
        baseWorkspace: 'programs',
        group: 'primary',
      },
    );
    expect(created).toEqual({
      id: 'custom:programs:pantry-intake',
      label: 'Pantry Intake',
      baseWorkspace: 'programs',
      pageId: null,
      group: 'primary',
    });

    const customPills: RailPillLike[] = withPantry.customWorkspaces.map((cw) => ({
      id: cw.id,
      label: cw.label,
      railGroup: cw.group,
    }));
    const ordered = applyRailToolkitOrder(DEFAULT_PRIMARY, DEFAULT_MORE, customPills, withPantry);
    expect(ordered.primary.map((p) => p.id)).toContain('custom:programs:pantry-intake');
    expect(
      resolveRailPillTargetTab('custom:programs:pantry-intake', withPantry.customWorkspaces),
    ).toBe('programs');
    expect(resolveRailPillTargetTab('donors', withPantry.customWorkspaces)).toBe('donors');

    const afterRemove = removeCustomWorkspaceFromToolkit(
      withPantry,
      ordered.primary.map((p) => p.id),
      ordered.more.map((p) => p.id),
      'custom:programs:pantry-intake',
    );
    expect(afterRemove.customWorkspaces).toEqual([]);

    const withAppearance = updateCustomWorkspaceInToolkit(
      withPantry,
      'custom:programs:pantry-intake',
      { label: 'Case Management', iconId: 'cases', colorId: 'cases', pageId: 'page-1' },
    );
    expect(withAppearance.customWorkspaces[0]).toEqual({
      id: 'custom:programs:pantry-intake',
      label: 'Case Management',
      baseWorkspace: 'programs',
      pageId: 'page-1',
      group: 'primary',
      iconId: 'cases',
      colorId: 'cases',
    });
  });

  it('persists and reloads toolkit config per organization in localStorage', () => {
    const config = parseRailToolkitConfig({
      primaryOrder: ['home', 'grants', 'donors'],
      moreOrder: ['financials', 'programs', 'campaigns'],
      customWorkspaces: [
        {
          id: 'custom:grants:calfood',
          label: 'CalFood Grants',
          baseWorkspace: 'grants',
          group: 'primary',
        },
      ],
    });
    expect(isCustomizedRailToolkit(config)).toBe(true);
    saveRailToolkitConfig('org-123', config);
    expect(loadRailToolkitConfig('org-123')).toEqual(config);

    saveRailToolkitConfig('org-123', emptyRailToolkitConfig());
    expect(isCustomizedRailToolkit(loadRailToolkitConfig('org-123'))).toBe(false);
  });

  it('drops pills onto target positions up or down and across groups while keeping Home pinned', () => {
    const start = emptyRailToolkitConfig();
    const primaryIds = DEFAULT_PRIMARY.map((p) => p.id);
    const moreIds = DEFAULT_MORE.map((p) => p.id);

    // Drag 'donors' up onto 'financials'
    const upConfig = dropPillOnTargetInToolkit(start, primaryIds, moreIds, 'donors', 'financials');
    const step1 = applyRailToolkitOrder(DEFAULT_PRIMARY, DEFAULT_MORE, [], upConfig);
    expect(step1.primary.map((p) => p.id)).toEqual([
      'home',
      'donors',
      'financials',
      'programs',
      'grants',
    ]);

    // Drag 'donors' down onto 'programs'
    const downConfig = dropPillOnTargetInToolkit(
      upConfig,
      step1.primary.map((p) => p.id),
      step1.more.map((p) => p.id),
      'donors',
      'programs',
    );
    const step2 = applyRailToolkitOrder(DEFAULT_PRIMARY, DEFAULT_MORE, [], downConfig);
    expect(step2.primary.map((p) => p.id)).toEqual([
      'home',
      'financials',
      'programs',
      'donors',
      'grants',
    ]);

    // Drag 'grants' onto 'home' -> lands at index 1 right below 'home'
    const ontoHome = dropPillOnTargetInToolkit(
      downConfig,
      step2.primary.map((p) => p.id),
      step2.more.map((p) => p.id),
      'grants',
      'home',
    );
    const step3 = applyRailToolkitOrder(DEFAULT_PRIMARY, DEFAULT_MORE, [], ontoHome);
    expect(step3.primary.map((p) => p.id)).toEqual([
      'home',
      'grants',
      'financials',
      'programs',
      'donors',
    ]);

    // Drag 'campaigns' from More onto 'programs' in Primary
    const fromMore = dropPillOnTargetInToolkit(
      ontoHome,
      step3.primary.map((p) => p.id),
      step3.more.map((p) => p.id),
      'campaigns',
      'programs',
    );
    const step4 = applyRailToolkitOrder(DEFAULT_PRIMARY, DEFAULT_MORE, [], fromMore);
    expect(step4.primary.map((p) => p.id)).toEqual([
      'home',
      'grants',
      'financials',
      'campaigns',
      'programs',
      'donors',
    ]);
    expect(step4.more.map((p) => p.id)).toEqual(['verification']);
  });
});
