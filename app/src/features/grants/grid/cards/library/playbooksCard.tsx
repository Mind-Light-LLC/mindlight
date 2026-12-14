/**
 * The Grant Guide card, in the Grants gallery (pages.md `playbooks`, fixed at 1x1).
 * Declares the `figure` closed stencil and the `dossier-split` expanded stencil.
 */
import { NotebookPen } from 'lucide-react';
import { defineCard, tabDoor } from '@features/widgets';
import type { CardModule, CardState, FigureModel, StencilView } from '@features/widgets';
import { useGrantsPageData } from '../../data/GrantsPageDataProvider';
import { cardStateOf, playbooksFace, playbooksModel } from './faceModels';
import { useGrantPlaybooksRead } from './libraryReads';
import { usePlaybooksExpandedModel } from './playbooksExpanded';

export const playbooksDefinition = defineCard({
  key: 'playbooks',
  title: 'Grant Guide',
  page: 'grants',
  group: 'grants',
  size: 'fixed',
});

function usePlaybooksState(): CardState {
  const { nonprofitId } = useGrantsPageData();
  const read = useGrantPlaybooksRead(nonprofitId);
  return cardStateOf(playbooksFace(read), read.retry, {
    title: 'No grant guidance yet',
    message: 'Published funder guidance and standing grant rules show up here.',
    action: tabDoor('grants', 'Open Grants'),
  });
}

function usePlaybooksFigure(view: StencilView): FigureModel {
  const { nonprofitId } = useGrantsPageData();
  return playbooksModel(useGrantPlaybooksRead(nonprofitId), view);
}

export const playbooksCard: CardModule = {
  card: playbooksDefinition,
  icon: NotebookPen,
  popup: {
    size: 'wide',
    sentence: 'Standing grant rules and funder playbooks your team and Phil follow.',
    source: 'From published Mind Light grant guidance and your organization rules.',
  },
  useCardState: usePlaybooksState,
  stencil: { kind: 'figure', useModel: usePlaybooksFigure },
  expanded: { kind: 'dossier-split', shape: 'wide', useModel: usePlaybooksExpandedModel },
};
