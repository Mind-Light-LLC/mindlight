/**
 * The Awards and obligations card (pages.md `awards`: 2x1 to 4x2, default 2x2). Shows
 * award totals and each award's funder via the `roster` closed stencil and opens to the
 * `graph-explorer` (gantt) expanded stencil.
 */
import { Award } from 'lucide-react';
import { cardSize, defineCard, tabDoor } from '@features/widgets';
import type { CardModule, CardState, RosterModel, StencilView } from '@features/widgets';
import { useGrantsPageData } from '../../data/GrantsPageDataProvider';
import { useAwardsExpandedModel } from './awardsExpanded';
import { awardsFace, awardsModel, cardStateOf } from './faceModels';

const s = cardSize;

const awardsDefinition = defineCard({
  key: 'awards',
  title: 'Awards and obligations',
  page: 'grants',
  group: 'money-totals',
  size: {
    min: s(2, 1),
    max: s(4, 2),
    presets: [s(2, 1), s(2, 2), s(4, 2)],
    defaultSize: s(2, 2),
  },
});

function useAwardsState(): CardState {
  const data = useGrantsPageData();
  return cardStateOf(awardsFace(data, '1x1'), data.retry, {
    title: 'No awards yet',
    message: 'Awards you record, and the obligations that come with them, show up here.',
    action: tabDoor('grants', 'Record an award'),
  });
}

function useAwardsRoster(view: StencilView): RosterModel {
  return awardsModel(useGrantsPageData(), view);
}

export const awardsCard: CardModule = {
  card: awardsDefinition,
  icon: Award,
  popup: {
    size: 'wide',
    sentence: 'Every award on record. Open one to read what its funder requires.',
    source: "From each awarded application on the Grants page, and each award's grant notice.",
  },
  useCardState: useAwardsState,
  stencil: { kind: 'roster', useModel: useAwardsRoster },
  expanded: { kind: 'graph-explorer', shape: 'wide', useModel: useAwardsExpandedModel },
};
