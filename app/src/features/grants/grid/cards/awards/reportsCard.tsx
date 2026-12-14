/**
 * The Funder reports card, in the Grants gallery (pages.md `reports`, job GR-12; fixed at 1x1).
 * Declares the `figure` closed stencil and the `media-gallery` expanded stencil.
 */
import { ClipboardList } from 'lucide-react';
import { defineCard, tabDoor } from '@features/widgets';
import type { CardModule, CardState, FigureModel } from '@features/widgets';
import { useGrantsPageData } from '../../data/GrantsPageDataProvider';
import { cardStateOf, reportsFace, reportsModel } from './faceModels';
import { useReportsExpandedModel } from './reportsExpanded';

const reportsDefinition = defineCard({
  key: 'reports',
  title: 'Funder reports',
  page: 'grants',
  group: 'grants',
  size: 'fixed',
});

function useReportsState(): CardState {
  const data = useGrantsPageData();
  return cardStateOf(reportsFace(data), data.retry, {
    title: 'No funder reports owed',
    message: 'Awards you record show up here so you can open each notice for its reporting rules.',
    action: tabDoor('grants', 'Open Grants'),
  });
}

function useReportsFigure(): FigureModel {
  return reportsModel(useGrantsPageData());
}

export const reportsCard: CardModule = {
  card: reportsDefinition,
  icon: ClipboardList,
  popup: {
    size: 'wide',
    sentence: 'Reports you owe funders. Open an award to read its reporting rules.',
    source:
      "From each award's grant notice, read one award at a time. A date shows only where the notice printed one.",
  },
  useCardState: useReportsState,
  stencil: { kind: 'figure', useModel: useReportsFigure },
  expanded: { kind: 'media-gallery', shape: 'wide', useModel: useReportsExpandedModel },
};
