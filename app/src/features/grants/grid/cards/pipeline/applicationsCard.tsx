/**
 * The Pipeline card (pages.md `applications`; access.md: the grants group). Declares the
 * `pipeline` closed stencil (`2x1..4x2`, default `4x1`) and the `kanban-board` expanded
 * stencil.
 */
import { ListOrdered } from 'lucide-react';
import { cardSize, defineCard, tabDoor } from '@features/widgets';
import type { CardModule, CardState, PipelineModel } from '@features/widgets';
import { useGrantsPageData } from '../../data/GrantsPageDataProvider';
import { useApplicationsExpandedModel } from './applicationsExpanded';
import { pipelineFace, pipelineStencilModel } from './pipelineFace';
import { cardStateOf } from './pipelineModel';

const s = cardSize;
const presets = [s(2, 1), s(4, 1), s(4, 2)];

export const applicationsDefinition = defineCard({
  key: 'applications',
  title: 'Pipeline',
  page: 'grants',
  group: 'grants',
  size: { min: s(2, 1), max: s(4, 2), presets, defaultSize: s(4, 1) },
});

function useApplicationsState(): CardState {
  const data = useGrantsPageData();
  return cardStateOf(pipelineFace(data, '1x1'), data.retry, {
    title: 'No applications yet',
    message: 'Applications you start, with their stage and the amount asked, show up here.',
    action: tabDoor('grants:draft', 'Start an application'),
  });
}

function usePipelineModel(): PipelineModel {
  return pipelineStencilModel(useGrantsPageData());
}

export const applicationsCard: CardModule = {
  card: applicationsDefinition,
  icon: ListOrdered,
  popup: {
    size: 'wide',
    sentence: 'Every grant from first read to hearing back, and how often you win.',
    source: 'From each application and its status, as recorded on the Grants page.',
  },
  useCardState: useApplicationsState,
  stencil: { kind: 'pipeline', useModel: usePipelineModel },
  expanded: { kind: 'kanban-board', shape: 'wide', useModel: useApplicationsExpandedModel },
};
