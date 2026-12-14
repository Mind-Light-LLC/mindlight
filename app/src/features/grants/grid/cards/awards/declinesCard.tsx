/**
 * The Declines card, in the Grants gallery (pages.md `declines`, job GR-10; fixed at 1x1).
 * Declares the `figure` closed stencil and the `dossier-split` expanded stencil.
 */
import { Undo2 } from 'lucide-react';
import { defineCard, tabDoor } from '@features/widgets';
import type { CardModule, CardState, FigureModel, StencilView } from '@features/widgets';
import { useGrantsPageData } from '../../data/GrantsPageDataProvider';
import { useDeclinesExpandedModel } from './declinesExpanded';
import { cardStateOf, declinesFace, declinesModel } from './faceModels';

const declinesDefinition = defineCard({
  key: 'declines',
  title: 'Declines',
  page: 'grants',
  group: 'grants',
  size: 'fixed',
});

function useDeclinesState(): CardState {
  const data = useGrantsPageData();
  return cardStateOf(declinesFace(data), data.retry, {
    title: 'No declines yet',
    message: 'Applications a funder declined show up here, with the decision on record.',
    action: tabDoor('grants', 'Open Grants'),
  });
}

function useDeclinesFigure(view: StencilView): FigureModel {
  return declinesModel(useGrantsPageData(), view);
}

export const declinesCard: CardModule = {
  card: declinesDefinition,
  icon: Undo2,
  popup: {
    size: 'wide',
    sentence: 'Applications a funder declined, with the decision and date.',
    source: 'From each declined application on the Grants page.',
  },
  useCardState: useDeclinesState,
  stencil: { kind: 'figure', useModel: useDeclinesFigure },
  expanded: { kind: 'dossier-split', shape: 'wide', useModel: useDeclinesExpandedModel },
};
