/**
 * The Answer Library card (pages.md `library`: 2x1 to 2x2, default 2x2; job GR-16).
 * Declares the `figure` closed stencil and the `media-gallery` expanded stencil.
 */
import { BookMarked } from 'lucide-react';
import { cardSize, defineCard, tabDoor } from '@features/widgets';
import type { CardModule, CardState, FigureModel } from '@features/widgets';
import { useGrantsPageData } from '../../data/GrantsPageDataProvider';
import { cardStateOf, libraryFace, libraryModel } from './faceModels';
import { useLibraryExpandedModel } from './libraryExpanded';

const s = cardSize;

export const libraryDefinition = defineCard({
  key: 'library',
  title: 'Answer Library',
  page: 'grants',
  group: 'grants',
  size: {
    min: s(2, 1),
    max: s(2, 2),
    presets: [s(2, 1), s(2, 2)],
    defaultSize: s(2, 2),
  },
});

function useLibraryState(): CardState {
  const data = useGrantsPageData();
  return cardStateOf(libraryFace(data, '1x1'), data.retry, {
    title: 'No saved answers',
    message: 'Answers you reuse across applications show up here.',
    action: tabDoor('grants', 'Open the answer library'),
  });
}

function useLibraryFigure(): FigureModel {
  return libraryModel(useGrantsPageData());
}

export const libraryCard: CardModule = {
  card: libraryDefinition,
  icon: BookMarked,
  popup: {
    size: 'wide',
    sentence: 'Approved grant answers with their sources, ready to check before reuse.',
    source: 'From past applications uploaded or answers approved on the Grants page.',
  },
  useCardState: useLibraryState,
  stencil: { kind: 'figure', useModel: useLibraryFigure },
  expanded: { kind: 'media-gallery', shape: 'wide', useModel: useLibraryExpandedModel },
};
