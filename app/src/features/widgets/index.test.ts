import { describe, expect, it } from 'vitest';
import { AnimatedNumber } from './grid/AnimatedNumber';
import * as widgets from './index';
import type {
  CardLensOverride,
  CardMarkChoice,
  CardPhilAuthority,
  CardTimeWindow,
  PhilCardCommandDetail,
  StakeholderWorkspaceSurfaceProps,
} from './index';

/** Every runtime export of the feature barrel, the only path pages may import widgets from. */
const SURFACE = [
  'AnimatedNumber BLUEPRINT_FACES BLUEPRINT_FIELD_KINDS BLUEPRINT_OUTCOMES',
  'BLUEPRINT_SENSITIVITIES BLUEPRINT_SOURCE_KINDS BlueprintParseError',
  'CANONICAL_POPUP_STENCIL_KINDS CARD_PARAM CHART_VARIANTS CanonicalMockupStudioSurface',
  'CanonicalStencilBody CardFace CardFrame EXPANDED_STENCIL_KINDS ExpandedStencilSurface',
  'GRID_GAP GRID_ROW_HEIGHT NARROW_BAR_PCT STENCIL_KINDS STENCIL_TEXT_BUDGETS',
  'StakeholderWorkspaceSurface StencilFace V8Area V8Avatars V8Axis V8Bars V8Battery V8Cap',
  'V8Col V8Donut V8Funnel V8Gantt V8Head V8Legend V8List V8Meters V8Mini V8Number',
  'V8People V8Pill V8Prose V8Pyramid V8Ring V8RowAction V8Sankey V8Source V8Strip V8Sub',
  'V8Table V8Timeline V8TitleStat V8Two V8ViewCard V8WaitingTools V8WeekBars V8YearRings',
  'WidgetCard WidgetGrid WidgetLibrary WorkspaceCardPage WorkspaceWidgets askPhilDoor',
  'assertZeroBubbleOverflow blueprintCardToSampleModel cardRegistry cardSize',
  'clampCardSize clampStencilText clearCrossWorkspaceHops compactSlotMoney',
  'createCustomViewCardModule createListCardModule createLocalCardLayoutStore',
  'createSavedCardLayoutStore defaultConnectedWorkspaceLinks defineCard emptyCardState',
  'findBubbleOverflows findWorkspaceBlueprint getWorkspaceBlueprintById',
  'getWorkspaceBlueprintPlaceholder isCanonicalCardWorkbenchEnabled isOverStencilBudget',
  'listWorkspaceBlueprints loadCustomViewSnapshot navigateToConnectedWorkspaceCard',
  'outsideBarLabel packToPlan parseBlueprint philCantShowState placementKey readCardParam',
  'renderBrief renderV8Cell returnFromCrossWorkspaceHop safeParseBlueprint settingsDoor',
  'sizeClass stripToStructure tabDoor useWorkspacePackPlan v8Faces v8Initials v8K v8Usd',
  'v8Vars writeCardParam',
].join(' ');

describe('the widgets feature barrel', () => {
  it('exports the widgets, the card page, the card model, the stencils, the animated number and nothing else', () => {
    expect(Object.keys(widgets).sort().join(' ')).toBe(SURFACE);
  });

  it('loads the view-card reader on demand and reads nothing without an organization', async () => {
    await expect(widgets.loadCustomViewSnapshot('', 'event_rsvps')).resolves.toEqual({});
  });

  it("hands card faces the grid's own AnimatedNumber, not a copy", () => {
    expect(widgets.AnimatedNumber).toBe(AnimatedNumber);
  });

  it('exposes zero-cost mutable card lens and Phil command types', () => {
    const authority: CardPhilAuthority = 'suggest';
    const win: CardTimeWindow = 'all_active';
    const mark: CardMarkChoice = 'default';
    const override: CardLensOverride = {
      philAuthority: authority,
      window: win,
      markOverride: mark,
      updatedAt: '2026-11-24T00:00:00.000Z',
    };
    const cmd: PhilCardCommandDetail = {
      action: 'create',
      page: 'finances',
      prompt: 'Show restricted funds',
    };
    const surfaceProps: StakeholderWorkspaceSurfaceProps = {};
    expect(override.philAuthority).toBe('suggest');
    expect(cmd.action).toBe('create');
    expect(surfaceProps).toBeDefined();
  });
});
