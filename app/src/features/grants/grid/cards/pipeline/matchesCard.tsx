/**
 * The Saved matches card (pages.md `matches`; access.md: the grants group). Declares the
 * `actions` closed stencil and the `media-gallery` expanded stencil.
 */
import { Search } from 'lucide-react';
import { cardSize, defineCard } from '@features/widgets';
import type { ActionsModel, CardModule, CardState, StencilView } from '@features/widgets';
import { useGrantsPageData } from '../../data/GrantsPageDataProvider';
import { openPhilGrantDiscovery } from '../../../workspace-v2/openPhilGrantDiscovery';
import { useMatchesExpandedModel } from './matchesExpanded';
import { matchesActionsModel, matchesFace } from './matchesFace';
import { cardStateOf } from './pipelineModel';

const s = cardSize;
const presets = [s(1, 1), s(2, 1), s(1, 2), s(2, 2)];

export const matchesDefinition = defineCard({
  key: 'matches',
  title: 'Saved matches',
  page: 'grants',
  group: 'grants',
  size: { min: s(1, 1), max: s(2, 2), presets, defaultSize: s(1, 1) },
});

function useMatchesState(): CardState {
  const data = useGrantsPageData();
  return cardStateOf(matchesFace(data, '1x1'), data.retry, {
    title: 'No saved matches',
    message: 'Grants you keep from a search show up here.',
    action: {
      label: 'Find grants',
      onClick: () => {
        openPhilGrantDiscovery({ nonprofitName: null });
      },
    },
  });
}

function useMatchesActions(view: StencilView): ActionsModel {
  return matchesActionsModel(useGrantsPageData(), view);
}

export const matchesCard: CardModule = {
  card: matchesDefinition,
  icon: Search,
  popup: {
    size: 'wide',
    sentence: 'Grants saved to check for fit, nearest deadline first.',
    source: 'From the grants saved on the Grants page. Search results nobody saved are not kept.',
  },
  useCardState: useMatchesState,
  stencil: { kind: 'actions', useModel: useMatchesActions },
  expanded: { kind: 'media-gallery', shape: 'wide', useModel: useMatchesExpandedModel },
};
