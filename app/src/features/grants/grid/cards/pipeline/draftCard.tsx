/**
 * The "Application in progress" card (pages.md `draft`; access.md: the grants group).
 * Declares the `checklist` closed stencil and the `creator-studio` expanded stencil.
 */
import { FileText } from 'lucide-react';
import { cardSize, defineCard, tabDoor } from '@features/widgets';
import type { CardModule, CardState, ChecklistModel, StencilView } from '@features/widgets';
import { useGrantsPageData } from '../../data/GrantsPageDataProvider';
import { useGrantsOpenLink } from '../../openLink';
import { useDraftExpandedModel } from './draftExpanded';
import { draftChecklistModel, draftFace } from './draftFace';
import { cardStateOf } from './pipelineModel';

const s = cardSize;
const presets = [s(1, 1), s(2, 1), s(1, 2), s(2, 2)];

export const draftDefinition = defineCard({
  key: 'draft',
  title: 'Application in progress',
  page: 'grants',
  group: 'grants',
  size: { min: s(1, 1), max: s(2, 2), presets, defaultSize: s(1, 2) },
});

function useDraftState(): CardState {
  const data = useGrantsPageData();
  return cardStateOf(draftFace(data, useGrantsOpenLink(), '1x1'), data.retry, {
    title: 'Nothing in progress',
    message: 'A draft you are writing, from the first notes through submit, shows up here.',
    action: tabDoor('grants:draft', 'Start an application'),
  });
}

function useDraftChecklist(view: StencilView): ChecklistModel {
  return draftChecklistModel(useGrantsPageData(), useGrantsOpenLink(), view);
}

export const draftCard: CardModule = {
  card: draftDefinition,
  icon: FileText,
  popup: {
    size: 'full',
    sentence: 'One application, section by section, and what each one still needs.',
    source: 'From the application as recorded on the Grants page.',
  },
  useCardState: useDraftState,
  stencil: { kind: 'checklist', useModel: useDraftChecklist },
  expanded: { kind: 'creator-studio', shape: 'wide', useModel: useDraftExpandedModel },
};
