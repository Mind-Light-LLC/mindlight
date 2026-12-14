/**
 * Stories (`stories`, PG-06), a gallery card (pages.md, Programs: 1x1 to 2x2, default 1x1).
 * Declares `stencil: { kind: 'checklist' }` backed by `storiesChecklistModel` and
 * `expanded: { kind: 'media-gallery' }` backed by `buildStoriesExpandedModel`.
 *
 * Access contract (access.md):
 * - Group: `programs`.
 * - Summary face: `hasSummaryFace: true`, omitting per-program rows at summary.
 * - Action classes: Look (read narratives); Prepare (draft with Phil on a program record);
 *   Send outside (publish, governed by `program-artifact-publish` behind an inline confirm).
 */
import { useEffect, useState } from 'react';
import { BookOpen } from 'lucide-react';
import { assistantActions } from '@api';
import { cardSize, defineCard } from '@features/widgets';
import type {
  CardModule,
  CardState,
  ChecklistModel,
  ExpandedActionEvent,
  ExpandedChipEvent,
  ExpandedStencilContext,
  MediaGalleryModel,
  StencilView,
} from '@features/widgets';
import { buildSeededArtifact } from '../../../artifacts/exportArtifact';
import { useProgramArtifacts } from '../../../artifacts/useProgramArtifacts';
import { useProgramsPageData } from '../../data/programsPageContext';
import { faceState } from '../CardFace';
import { buildStoriesExpandedModel, type StoriesFilterView } from './storiesExpanded';
import { storiesChecklistModel, storiesFace } from './storiesFace';
import { STORY_THEMES, streamImpactStoryDraft } from './workspacesWorkbenchModel';

function useStoriesState(): CardState {
  const data = useProgramsPageData();
  const doors = data.bodies?.doors;
  const create = doors ? { label: 'Create a program', onClick: doors.onCreate } : undefined;
  return faceState(storiesFace(data, '1x1'), data.retry, create);
}

function useStoriesChecklist(view: StencilView): ChecklistModel {
  return storiesChecklistModel(useProgramsPageData(), view);
}

function useStoriesExpanded(ctx: ExpandedStencilContext): MediaGalleryModel {
  const data = useProgramsPageData();
  const [selectedProgramId, setSelectedProgramId] = useState<string | null>(
    ctx.initialFilter?.item ?? null,
  );
  const [filterView, setFilterView] = useState<StoriesFilterView>('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (ctx.initialFilter?.item) setSelectedProgramId(ctx.initialFilter.item);
  }, [ctx.initialFilter?.item]);

  const selectedProgram =
    data.programs.find((p) => p.id === selectedProgramId) ?? data.programs[0] ?? null;

  const { artifacts, reload, createFromSpine } = useProgramArtifacts(
    ctx.visibility === 'full' && selectedProgram ? data.nonprofitId : undefined,
    selectedProgram?.id ?? '',
  );

  const onSelectChip = (event: ExpandedChipEvent) => {
    if (event.groupId === 'lens') {
      setSelectedProgramId(event.chipId);
      return;
    }
    if (event.groupId === 'view') {
      if (event.chipId === 'published' || event.chipId === 'drafts') {
        setFilterView(event.chipId);
      } else {
        setFilterView('all');
      }
    }
  };

  const onAction = async (event: ExpandedActionEvent) => {
    if (!selectedProgram) return;

    if (event.actionId === 'edit-program') {
      data.bodies?.doors?.onEdit(selectedProgram);
      return;
    }

    if (event.actionId === 'stream-story') {
      streamImpactStoryDraft(data, selectedProgram, STORY_THEMES[0], [], ctx.collapse);
      return;
    }

    if (event.actionId === 'create-draft') {
      setBusyId('create-draft');
      try {
        const seeded = buildSeededArtifact(
          'donor_update',
          selectedProgram as unknown as Record<string, unknown>,
        );
        await createFromSpine('donor_update', seeded);
        ctx.onDataMutated?.(['stories']);
      } finally {
        setBusyId(null);
      }
      return;
    }

    if (event.actionId === 'publish-artifact' && event.itemId) {
      const artifact = artifacts.find((item) => item.id === event.itemId);
      if (!artifact) return;
      setBusyId(artifact.id);
      try {
        await assistantActions.execute(
          'program-artifact-publish',
          {
            artifactId: artifact.id,
            visibility: artifact.artifact_type === 'program_page' ? 'public' : 'funder',
            skipApproval: true,
          },
          data.nonprofitId,
          {},
          { allowUnsafePayloadKeys: true },
        );
        await reload();
        ctx.onDataMutated?.(['stories']);
      } finally {
        setBusyId(null);
      }
      return;
    }

    if (event.actionId === 'publish-program-story' && event.itemId) {
      const targetProgram = data.programs.find((p) => p.id === event.itemId) ?? selectedProgram;
      setBusyId(targetProgram.id);
      try {
        await assistantActions.execute(
          'program-artifact-publish',
          {
            programId: targetProgram.id,
            visibility: 'public',
            skipApproval: true,
          },
          data.nonprofitId,
          {},
          { allowUnsafePayloadKeys: true },
        );
        await reload();
        data.retry();
        ctx.onDataMutated?.(['stories']);
      } finally {
        setBusyId(null);
      }
    }
  };

  return buildStoriesExpandedModel({
    data,
    visibility: ctx.visibility,
    selectedProgramId: selectedProgram?.id ?? null,
    filterView,
    artifacts,
    busyId,
    handlers: { onSelectChip, onAction },
  });
}

export const storiesCard: CardModule = {
  card: defineCard({
    key: 'stories',
    title: 'Stories',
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
  icon: BookOpen,
  popup: {
    size: 'full',
    sentence:
      'Program narratives, donor updates and stories from the field, kept on each program record.',
    source: 'From each program record and its drafted artifacts.',
  },
  useCardState: useStoriesState,
  stencil: { kind: 'checklist', useModel: useStoriesChecklist },
  expanded: { kind: 'media-gallery', useModel: useStoriesExpanded },
};
