import { describe, expect, it } from 'vitest';
import * as grid from './index';
import type {
  CardLensOverride,
  CardMarkChoice,
  CardPhilAuthority,
  CardTimeWindow,
  PhilCardCommandDetail,
} from './index';

const SURFACE = [
  'AUDITOR_READ_ONLY_CARD_POLICY AnimatedNumber CARD_GROUPS CARD_KEY_PATTERN CARD_PAGES',
  'CARD_PARAM CASEWORKER_HOUSEHOLD_CARD_POLICY CHART_VARIANTS CROSS_WORKSPACE_HOP_EVENT',
  'CardFace CardFrame CardGrid',
  'DUAL_APPROVER_DISBURSEMENT_CARD_POLICY FALLBACK_NOTICE GRID_GAP GRID_MAX_COLUMNS',
  'GRID_ROW_HEIGHT INCOME_VERIFICATION_EVIDENCE_CARD_POLICY ROLE_VISIBILITY_OVERRIDES',
  'STENCIL_KINDS StencilFace WorkspaceCardPage addCard askPhilDoor canOpenCard',
  'cardAccessViewOnly cardCatalog cardRegistry cardSize cardVisibility clampCardSize',
  'clearCardLensOverride clearCrossWorkspaceHops columnCount columnWidth',
  'consumePendingWorkspaceArrival createLocalCardLayoutStore createSavedCardLayoutStore',
  'dashboardTabForCardPage defaultConnectedWorkspaceLinks defaultLayout defineCard',
  'dispatchPhilCardCommand emptyCardState evaluateCardAccessPolicy galleryKeys',
  'groupVisibility hasAssignedCaseAccess inferPromptCardAccessPolicy isAuditorViewer',
  'isCanonicalCardWorkbenchEnabled mergeLayout moveCard navigateToConnectedWorkspaceCard',
  'nearestPreset nextPresetSize ownProgramOnly peekCrossWorkspaceHopForTarget placementKey',
  'readCardLensOverride readCardParam removeCard reorderCard resizeCard',
  'returnFromCrossWorkspaceHop sameSize settingsDoor shownCards sizeClass stretchBox',
  'tabDoor useCardLensConfig visibleItems warmSavedCardLayout workspaceLabelForPage',
  'writeCardLensOverride writeCardParam',
].join(' ');

/** Storage held in memory, so the whole model runs here without a browser. */
function memoryStorage(): Storage {
  const entries = new Map<string, string>();
  return {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => {
      entries.set(key, value);
    },
  } as unknown as Storage;
}

describe('the card grid barrel', () => {
  it('exports the model, the grid, the page shell, the stencils and nothing else', () => {
    expect(Object.keys(grid).sort().join(' ')).toBe(SURFACE);
  });

  it('carries a page from its default layout through an arrange to a reload', async () => {
    const range = { min: grid.cardSize(1, 1), max: grid.cardSize(4, 2) };
    const runway = grid.defineCard({
      key: 'runway',
      title: 'Cash on hand',
      page: 'finances',
      group: 'money-totals',
      size: { ...range, defaultSize: grid.cardSize(2, 2) },
    });
    const waiting = grid.defineCard({
      key: 'waiting',
      title: 'Waiting on you',
      page: 'finances',
      group: 'money-totals',
      size: 'fixed',
    });
    const matches = grid.defineCard({
      key: 'matches',
      title: 'New matches',
      page: 'grants',
      group: 'grants',
      size: 'fixed',
    });
    const catalog = grid.cardCatalog('finances', [runway, waiting, matches]);
    const defaults = grid.defaultLayout(['runway', 'waiting'], catalog);
    const storage = memoryStorage();
    const store = grid.createLocalCardLayoutStore(() => storage);
    const scope: grid.CardLayoutScope = { orgKey: 'org-123', page: 'finances' };

    const opened = grid.mergeLayout(defaults, await store.load(scope), catalog);
    expect(opened).toEqual(defaults);
    const drawn = grid.clampCardSize(runway.defaultSize, runway, grid.columnCount(390));
    expect(grid.sizeClass(drawn)).toBe('tall');

    const moved = grid.reorderCard(opened, 'waiting', 'runway');
    const arranged = grid.addCard(grid.removeCard(moved, 'runway'), 'grants.matches', catalog);
    await store.save(scope, arranged);

    const reopened = grid.mergeLayout(defaults, await store.load(scope), catalog);
    expect(reopened).toEqual(arranged);
    expect(grid.visibleItems(reopened).map((item) => item.key)).toEqual([
      'waiting',
      'grants.matches',
    ]);
    expect(grid.galleryKeys(reopened, catalog)).toEqual(['runway']);

    const authority: CardPhilAuthority = 'approve';
    const win: CardTimeWindow = 'next_30_days';
    const mark: CardMarkChoice = 'bars';
    const patch: Omit<Partial<CardLensOverride>, 'updatedAt'> = {
      philAuthority: authority,
      window: win,
      markOverride: mark,
    };
    const cmd: PhilCardCommandDetail = {
      action: 'update',
      page: 'finances',
      cardKey: 'runway',
      patch,
    };
    expect(typeof grid.useCardLensConfig).toBe('function');
    expect(typeof grid.writeCardLensOverride).toBe('function');
    expect(typeof grid.readCardLensOverride).toBe('function');
    expect(typeof grid.clearCardLensOverride).toBe('function');
    expect(typeof grid.dispatchPhilCardCommand).toBe('function');
    expect(cmd.cardKey).toBe('runway');
  });
});
