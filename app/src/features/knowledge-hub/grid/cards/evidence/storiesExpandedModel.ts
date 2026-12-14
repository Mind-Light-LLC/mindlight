/**
 * Expanded stencil model for Results and stories (`media-gallery` wide).
 */
import { useState } from 'react';
import type { Aspiration } from '@api';
import type { ExpandedStencilContext, MediaGalleryModel } from '@features/widgets';
import { classifyMemoryFacet } from '../../../memories/memoryFacets';
import { sanitizeFactDisplayText } from '../../../memories/memoryProvenance';
import type { MemoryEntry } from '../../../types';
import { countText, shortDate } from '../../memoryFaces';
import { useMemoryPageData, type MemoryRead } from '../../memoryPageData';
import {
  buildModuleAskPhilDraft,
  openMemorySidePortalDraft,
} from '../../workbench/memorySidePortalBridge';
import { storiesFace } from './evidenceFaces';

const INACTIVE_MEMORY_STATUSES = new Set(['candidate', 'forgotten', 'superseded']);

export interface StoriesReadPayload {
  aspirations: Aspiration[];
  memories: MemoryEntry[];
}

export function useStoriesExpandedModel(
  ctx: ExpandedStencilContext,
  stories: MemoryRead<StoriesReadPayload>,
): MediaGalleryModel {
  const data = useMemoryPageData();
  const [lens, setLens] = useState<'all' | 'outcomes' | 'stories'>('all');
  const face = storiesFace(stories.value.aspirations, stories.value.memories);

  if (stories.state === 'loading') {
    return {
      loading: true,
      items: [],
      zeroLine: 'Outcomes you can show and quotes with consent to use are not on record yet.',
    };
  }
  if (stories.state === 'failed') {
    return {
      error: 'Could not load results and stories right now.',
      items: [],
      zeroLine: 'Outcomes you can show and quotes with consent to use are not on record yet.',
    };
  }

  const activeOutcomes = stories.value.aspirations.filter((a) => !a.deleted_at && !a.retired_at);
  const activeStories = stories.value.memories.filter((entry) => {
    const status = (entry.status ?? '').trim().toLowerCase();
    return !INACTIVE_MEMORY_STATUSES.has(status) && classifyMemoryFacet(entry) === 'impact';
  });

  const isSummary = ctx.visibility === 'summary';
  const items: MediaGalleryModel['items'] = isSummary
    ? face
      ? [
          {
            id: 'sum-outcomes',
            eyebrow: 'Programs',
            title: 'Recorded outcomes',
            meta: 'Summary view hides details',
            metric: countText(activeOutcomes.length),
            action: { id: 'open-programs', label: 'Open Programs', tone: 'outline' },
          },
          {
            id: 'sum-stories',
            eyebrow: 'Memory',
            title: 'Saved impact stories',
            meta: 'Summary view hides quotes',
            metric: countText(activeStories.length),
            action: { id: 'draft-phil', label: 'Draft with Phil', tone: 'outline' },
          },
        ]
      : []
    : [
        ...(lens === 'all' || lens === 'outcomes'
          ? activeOutcomes.map((o, idx) => ({
              id: o.id || `outcome-${idx}`,
              eyebrow: 'Outcome',
              title: o.title?.trim() || 'Recorded outcome',
              meta: o.description?.trim() || 'From Programs',
              metric: o.metric?.trim() || 'Outcome',
              action: { id: 'open-programs', label: 'Open Programs', tone: 'outline' as const },
            }))
          : []),
        ...(lens === 'all' || lens === 'stories'
          ? activeStories
              .map((entry, idx) => {
                const clean = sanitizeFactDisplayText(entry.content);
                if (!clean) return null;
                return {
                  id: entry.id || `story-${idx}`,
                  eyebrow: 'Saved story',
                  title: clean,
                  meta: shortDate(entry.updated_at ?? entry.created_at) ?? 'From Memory',
                  metric: 'Impact',
                  action: { id: 'draft-phil', label: 'Use in draft', tone: 'outline' as const },
                };
              })
              .filter((x): x is NonNullable<typeof x> => x !== null)
          : []),
      ];

  return {
    headline: face?.headline,
    statusPill: face?.subtitle,
    lens: {
      activeId: lens,
      chips: [
        { id: 'all', label: 'All' },
        { id: 'outcomes', label: 'Outcomes' },
        { id: 'stories', label: 'Saved stories' },
      ],
    },
    headerActions: [
      { id: 'draft-phil', label: 'Draft boilerplate', tone: 'primary' },
      { id: 'open-programs', label: 'Edit in Programs', tone: 'outline' },
    ],
    items,
    handlers: {
      onSelectChip: ({ groupId, chipId }) => {
        if (
          groupId === 'lens' &&
          (chipId === 'all' || chipId === 'outcomes' || chipId === 'stories')
        ) {
          setLens(chipId);
        }
      },
      onAction: ({ actionId }) => {
        if (actionId === 'open-programs') {
          data.edit('programs');
          ctx.collapse();
        } else if (actionId === 'draft-phil') {
          const draft = buildModuleAskPhilDraft({
            cardKey: 'stories',
            cardTitle: 'Results and stories',
            org: data.org.value,
            programs: data.programs.value,
            team: data.team.value,
            now: data.now,
          });
          openMemorySidePortalDraft(draft, ctx.collapse);
        }
      },
    },
    zeroLine: 'Outcomes you can show and quotes with consent to use are not on record yet.',
  };
}
