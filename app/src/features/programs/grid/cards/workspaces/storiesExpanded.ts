/**
 * Pure expanded model builder for Stories (`stories`, media-gallery).
 * Shows drafted program artifacts (when present) or per-program story readiness tiles,
 * with a confirmed publication action (`program-artifact-publish`) and a Side Portal
 * impact story drafter. At summary visibility, exposes counts only with no names.
 */
import {
  clampStencilText,
  type ExpandedAction,
  type ExpandedStencilHandlers,
  type MediaGalleryModel,
} from '@features/widgets';
import {
  artifactTypeLabel,
  lifecycleLabel,
  type ProgramArtifactRecord,
} from '../../../artifacts/programArtifactTypes';
import { sanitizeProgramDescription } from '../../../utils/sanitizeProgramDescription';
import type { ProgramsPageData, ProgramsPageProgram } from '../../data/programsPageData';
import { countOf, programsReadState, wholeDollars } from '../expandedModelState';
import type { StoriesProgram } from './storiesFace';

export type StoriesFilterView = 'all' | 'published' | 'drafts';

export interface StoriesExpandedInput {
  data: ProgramsPageData;
  visibility: 'full' | 'summary';
  selectedProgramId: string | null;
  filterView: StoriesFilterView;
  artifacts: readonly ProgramArtifactRecord[];
  busyId: string | null;
  handlers: ExpandedStencilHandlers;
}

function storyStatusOf(program: StoriesProgram): string {
  if (sanitizeProgramDescription(program.public_blurb)) return 'Public blurb ready';
  if (sanitizeProgramDescription(program.description)) return 'Description written';
  return 'Ready to draft';
}

function metricForProgram(data: ProgramsPageData, program: ProgramsPageProgram): string {
  const enrolled = data.activeEnrollment?.byProgram[program.id] ?? program.beneficiaries_served;
  if (typeof enrolled === 'number' && enrolled > 0) return countOf(enrolled, 'served', 'served');
  const fin = data.financials[program.id];
  if (typeof fin?.budget === 'number') return wholeDollars(fin.budget);
  return clampStencilText((program.status ?? 'active').replace(/[_-]+/g, ' '), 'chip');
}

function artifactToTile(
  artifact: ProgramArtifactRecord,
  busyId: string | null,
): MediaGalleryModel['items'][number] {
  const isPublished = artifact.lifecycle_state === 'published';
  const sectionCount = artifact.content?.sections?.length ?? 0;
  const action: ExpandedAction = isPublished
    ? { id: 'published', label: clampStencilText('Published', 'cta'), tone: 'done', disabled: true }
    : {
        id: 'publish-artifact',
        label: clampStencilText(busyId === artifact.id ? 'Publishing...' : 'Publish story', 'cta'),
        tone: 'primary',
        disabled: busyId === artifact.id,
        confirm: {
          prompt: clampStencilText(
            `Publish "${artifact.title}" for external viewing?`,
            'calloutNote',
          ),
          confirmLabel: clampStencilText('Publish', 'cta'),
        },
      };
  return {
    id: artifact.id,
    eyebrow: clampStencilText(artifactTypeLabel(artifact.artifact_type), 'eyebrow'),
    title: clampStencilText(artifact.title, 'rowTitle'),
    meta: clampStencilText(lifecycleLabel(artifact.lifecycle_state), 'chip'),
    metric: sectionCount > 0 ? countOf(sectionCount, 'section') : 'Story draft',
    action,
  };
}

function programToTile(
  data: ProgramsPageData,
  program: StoriesProgram,
  busyId: string | null,
): MediaGalleryModel['items'][number] {
  const hasPublicBlurb = Boolean(sanitizeProgramDescription(program.public_blurb));
  return {
    id: program.id,
    eyebrow: clampStencilText(program.category ?? 'Program story', 'eyebrow'),
    title: clampStencilText(program.name, 'rowTitle'),
    meta: clampStencilText(storyStatusOf(program), 'eyebrow'),
    metric: metricForProgram(data, program),
    action: {
      id: 'publish-program-story',
      label: clampStencilText(busyId === program.id ? 'Publishing...' : 'Publish story', 'cta'),
      tone: hasPublicBlurb ? 'primary' : 'outline',
      disabled: busyId === program.id,
      confirm: {
        prompt: clampStencilText(
          `Publish a donor and public story for ${program.name}?`,
          'calloutNote',
        ),
        confirmLabel: clampStencilText('Publish', 'cta'),
      },
    },
  };
}

/** Builds the `media-gallery` model for `storiesCard`. */
export function buildStoriesExpandedModel(input: StoriesExpandedInput): MediaGalleryModel {
  const { data, visibility, filterView, artifacts, busyId, handlers } = input;
  const read = programsReadState(data);
  const zeroLine = 'No programs yet. Create a program first to draft and publish stories.';

  if (read.loading || read.error || data.programs.length === 0) {
    return { ...read, zeroLine, items: [], handlers };
  }

  const servedPill = data.peopleServed
    ? clampStencilText(`30d: ${data.peopleServed.active_people} served`, 'chip')
    : clampStencilText(countOf(data.programs.length, 'program'), 'chip');

  if (visibility === 'summary') {
    const publishedCount = artifacts.filter((a) => a.lifecycle_state === 'published').length;
    return {
      headline: String(data.programs.length),
      statusPill: servedPill,
      zeroLine,
      items: [
        {
          id: 'summary-totals',
          eyebrow: clampStencilText('Stories summary', 'eyebrow'),
          title: clampStencilText(
            countOf(data.programs.length, 'program on record', 'programs on record'),
            'rowTitle',
          ),
          meta: clampStencilText('Totals only at summary visibility', 'eyebrow'),
          metric: publishedCount > 0 ? countOf(publishedCount, 'published') : servedPill,
          action: {
            id: 'summary-only',
            label: clampStencilText('Summary view', 'cta'),
            tone: 'quiet',
            disabled: true,
          },
        },
      ],
      handlers,
    };
  }

  const selected = data.programs.find((p) => p.id === input.selectedProgramId) ?? data.programs[0];

  const filteredArtifacts = artifacts.filter((artifact) => {
    if (filterView === 'published') return artifact.lifecycle_state === 'published';
    if (filterView === 'drafts') return artifact.lifecycle_state !== 'published';
    return true;
  });

  const items: MediaGalleryModel['items'] =
    artifacts.length > 0
      ? filteredArtifacts.map((artifact) => artifactToTile(artifact, busyId))
      : data.programs.map((program) => programToTile(data, program as StoriesProgram, busyId));

  const headerActions: ExpandedAction[] = [
    {
      id: 'stream-story',
      label: clampStencilText('Draft impact story', 'cta'),
      tone: 'primary',
    },
    {
      id: 'create-draft',
      label: clampStencilText('New story draft', 'cta'),
      tone: 'outline',
      disabled: busyId === 'create-draft',
    },
    ...(data.bodies?.doors
      ? [
          {
            id: 'edit-program',
            label: clampStencilText('Edit program', 'cta'),
            tone: 'quiet' as const,
          },
        ]
      : []),
  ];

  const lens =
    data.programs.length > 1
      ? {
          chips: data.programs.slice(0, 6).map((program) => ({
            id: program.id,
            label: clampStencilText(program.name, 'chip'),
          })),
          activeId: selected.id,
        }
      : undefined;

  const views =
    artifacts.length > 0
      ? {
          chips: [
            { id: 'all', label: clampStencilText('All stories', 'chip') },
            { id: 'published', label: clampStencilText('Published', 'chip') },
            { id: 'drafts', label: clampStencilText('Drafts', 'chip') },
          ],
          activeId: filterView,
        }
      : undefined;

  return {
    headline: String(artifacts.length > 0 ? artifacts.length : data.programs.length),
    statusPill: servedPill,
    zeroLine:
      filterView === 'published'
        ? 'No published stories for this program yet.'
        : 'No story drafts for this program yet.',
    lens,
    views,
    headerActions,
    items,
    handlers,
  };
}
