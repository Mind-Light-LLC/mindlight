/**
 * Templates (`templates`, from the gallery): resizable 1x1 to 2x2, default 1x1. Declares
 * `stencil: { kind: 'setup' }` backed by `templatesSetupModel` and
 * `expanded: { kind: 'creator-studio' }` backed by `buildTemplatesExpandedModel`.
 * Applying a template always opens the human Blueprint sheet via
 * `data.bodies.doors.onCreate(templateToDraft(...))` so every field is reviewed before saving.
 *
 * Access contract (access.md):
 * - Group: `programs`.
 * - Summary face: `hasSummaryFace: true` (static catalog, no organization or personal data).
 * - Action classes: Look (browse templates); Prepare / Tidy the record (start a program draft
 *   for human confirmation through `data.bodies.doors.onCreate`).
 */
import { useState } from 'react';
import { LayoutTemplate } from 'lucide-react';
import { cardSize, defineCard } from '@features/widgets';
import type {
  CardModule,
  CardState,
  CreatorStudioModel,
  ExpandedActionEvent,
  ExpandedChipEvent,
  ExpandedStencilContext,
  SetupModel,
  StencilView,
} from '@features/widgets';
import { useResourceLimit } from '@hooks/useResourceLimit';
import { dispatchDashboardTabNavigation } from '@lib/dashboardNavigation';
import { useProgramsPageData } from '../../data/programsPageContext';
import { faceState } from '../CardFace';
import { BLUEPRINT_OPTIONS } from './templatesBlueprintCatalog';
import {
  buildTemplatesExpandedModel,
  launchTemplateCharter,
  resolveBlueprintOption,
  resolveTemplateDraft,
} from './templatesExpanded';
import { templatesFace, templatesSetupModel } from './templatesFace';

function useTemplatesState(): CardState {
  const data = useProgramsPageData();
  return faceState(templatesFace(data, '1x1'), data.retry);
}

function useTemplatesSetup(view: StencilView): SetupModel {
  const data = useProgramsPageData();
  const startRun = () => {
    if (data.bodies?.doors) {
      data.bodies.doors.onCreate();
      return;
    }
    dispatchDashboardTabNavigation('programs:templates', 'Start a program');
  };
  return templatesSetupModel(data, view, startRun);
}

function useTemplatesExpanded(ctx: ExpandedStencilContext): CreatorStudioModel {
  const data = useProgramsPageData();
  const { isAtLimit } = useResourceLimit('programs', data.programs.length);
  const [selectedBlueprintId, setSelectedBlueprintId] = useState<string>(BLUEPRINT_OPTIONS[0].id);
  const [cadence, setCadence] = useState<string>(BLUEPRINT_OPTIONS[0].frequency);

  const blueprint = resolveBlueprintOption(selectedBlueprintId);
  const atLimit = Boolean(isAtLimit);

  const onSelectChip = (event: ExpandedChipEvent) => {
    if (event.groupId === 'blueprint') {
      const next = resolveBlueprintOption(event.chipId);
      setSelectedBlueprintId(next.id);
      setCadence(next.frequency);
      return;
    }
    if (event.groupId === 'cadence') {
      setCadence(event.chipId);
    }
  };

  const onAction = (event: ExpandedActionEvent) => {
    if (event.actionId === 'apply-template') {
      if (atLimit || !data.bodies?.doors) return;
      const draft = resolveTemplateDraft(blueprint, cadence);
      data.bodies.doors.onCreate(draft);
      ctx.collapse();
      return;
    }
    if (event.actionId === 'start-blank') {
      if (atLimit || !data.bodies?.doors) return;
      data.bodies.doors.onCreate();
      ctx.collapse();
      return;
    }
    if (event.actionId === 'stream-charter') {
      launchTemplateCharter(blueprint, cadence, ctx.collapse);
    }
  };

  return buildTemplatesExpandedModel({
    data,
    visibility: ctx.visibility,
    selectedBlueprintId: blueprint.id,
    cadence,
    atLimit,
    handlers: { onSelectChip, onAction },
  });
}

export const templatesCard: CardModule = {
  card: defineCard({
    key: 'templates',
    title: 'Templates',
    page: 'programs',
    group: 'programs',
    hasSummaryFace: true,
    size: {
      min: cardSize(1, 1),
      max: cardSize(2, 2),
      presets: [cardSize(1, 1), cardSize(2, 1), cardSize(2, 2)],
      defaultSize: cardSize(1, 1),
    },
  }),
  icon: LayoutTemplate,
  popup: {
    size: 'full',
    sentence: 'Prebuilt program shapes to start from, editable before anything is saved.',
    source: 'From the Mind Light template catalog.',
  },
  useCardState: useTemplatesState,
  stencil: { kind: 'setup', useModel: useTemplatesSetup },
  expanded: { kind: 'creator-studio', useModel: useTemplatesExpanded },
};
