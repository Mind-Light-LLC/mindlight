/**
 * Expanded stencil models for Funders and grants (`graph-explorer` stacked-bars)
 * and Files and uploads (`media-gallery`).
 */
import { useState } from 'react';
import type { LibraryItem, StructuredGrant } from '@api';
import { downloadLibraryFile } from '@features/files';
import {
  compactSlotMoney,
  type ExpandedStencilContext,
  type GraphExplorerModel,
  type MediaGalleryModel,
} from '@features/widgets';
import { DISCIPLINE_LABEL, isDiscipline } from '@lib/disciplines';
import { countText, plural, shortDate } from '../../memoryFaces';
import { useMemoryPageData, type MemoryRead } from '../../memoryPageData';
import { PROFILE_EDIT_TAB } from '../core/coreCards';
import { PROOF_DOCS_COPY, filesFace, fundingFace } from './evidenceFaces';
import { flattenGroupedLibrary, type SafeFilesLibraryState } from './filesLibraryRead';

const CLOSED_GRANT_STATUSES = new Set(['rejected', 'declined', 'archived', 'closed', 'withdrawn']);

function disciplineLabel(raw: string | null | undefined): string {
  const clean = typeof raw === 'string' ? raw.trim() : '';
  if (!clean) return 'Unfiled';
  return isDiscipline(clean) ? DISCIPLINE_LABEL[clean] : clean;
}

export function useFundingExpandedModel(
  ctx: ExpandedStencilContext,
  grants: MemoryRead<StructuredGrant[]>,
): GraphExplorerModel {
  const data = useMemoryPageData();
  const [lens, setLens] = useState<'active' | 'all'>('active');
  const face = fundingFace(grants.value, data.now);

  if (grants.state === 'loading') {
    return {
      loading: true,
      graph: null,
      callout: { eyebrow: 'Funders and grants', value: '$0', note: 'Loading grants.' },
      metrics: [],
      zeroLine: 'Each active grant, what you asked for, and the next deadline show up here.',
    };
  }
  if (grants.state === 'failed') {
    return {
      error: 'Could not load grants right now.',
      graph: null,
      callout: { eyebrow: 'Funders and grants', value: '$0', note: 'Could not load grants.' },
      metrics: [],
      zeroLine: 'Each active grant, what you asked for, and the next deadline show up here.',
    };
  }

  const activeGrants = grants.value.filter(
    (g) => !CLOSED_GRANT_STATUSES.has((g.status ?? '').trim().toLowerCase()),
  );
  const shown = lens === 'active' ? activeGrants : grants.value;

  const buckets = new Map<string, { activeAmt: number; closedAmt: number; count: number }>();
  for (const grant of shown) {
    const status = (grant.status ?? 'In progress').trim() || 'In progress';
    const key = status.charAt(0).toUpperCase() + status.slice(1).toLowerCase();
    const prev = buckets.get(key) ?? { activeAmt: 0, closedAmt: 0, count: 0 };
    const amt =
      typeof grant.amountRequested === 'number' && Number.isFinite(grant.amountRequested)
        ? Math.max(0, grant.amountRequested)
        : 0;
    const isClosed = CLOSED_GRANT_STATUSES.has(status.toLowerCase());
    buckets.set(key, {
      activeAmt: prev.activeAmt + (isClosed ? 0 : amt),
      closedAmt: prev.closedAmt + (isClosed ? amt : 0),
      count: prev.count + 1,
    });
  }

  const entries = [...buckets.entries()].slice(0, 6);
  const totalRequested = activeGrants.reduce(
    (sum, g) =>
      sum +
      (typeof g.amountRequested === 'number' && Number.isFinite(g.amountRequested)
        ? Math.max(0, g.amountRequested)
        : 0),
    0,
  );
  const useAmountScale = entries.some(([, b]) => b.activeAmt + b.closedAmt > 0);
  const cols = entries.map(([, b]) =>
    useAmountScale
      ? [Math.round(b.activeAmt / 1000), Math.round(b.closedAmt / 1000)]
      : [b.count, 0],
  );
  const ax = entries.map(([k]) => k);

  return {
    headline: face?.headline,
    statusPill: face?.chip ?? `${countText(activeGrants.length)} active`,
    lens: {
      activeId: lens,
      chips: [
        { id: 'active', label: 'Active grants' },
        { id: 'all', label: 'All grants' },
      ],
    },
    headerActions: [{ id: 'open-grants', label: 'Open Grants', tone: 'primary' }],
    graph:
      face && cols.length > 0
        ? {
            kind: 'bars',
            data: {
              cols,
              slots: Math.max(cols.length, 3),
              ax,
              channels: useAmountScale ? ['Active ($K)', 'Closed ($K)'] : ['Grants'],
            },
            channels: useAmountScale ? ['Active ($K)', 'Closed ($K)'] : ['Grants'],
          }
        : null,
    callout: {
      eyebrow: 'Active pipeline',
      value:
        totalRequested > 0
          ? compactSlotMoney(totalRequested, 'pill')
          : `${countText(grants.value.length)} ${plural(grants.value.length, 'grant', 'grants')}`,
      note: face?.chip
        ? `Nearest deadline ${face.chip}. ${face.subtitle}.`
        : (face?.subtitle ?? 'From Grants.'),
    },
    metrics: face
      ? [
          { label: 'Active grants', value: countText(activeGrants.length) },
          {
            label: 'Total requested',
            value: totalRequested > 0 ? compactSlotMoney(totalRequested, 'pill') : '$0',
          },
          { label: 'Total on record', value: countText(grants.value.length) },
        ]
      : [],
    handlers: {
      onSelectChip: ({ groupId, chipId }) => {
        if (groupId === 'lens' && (chipId === 'active' || chipId === 'all')) {
          setLens(chipId);
        }
      },
      onAction: ({ actionId }) => {
        if (actionId === 'open-grants') {
          data.edit('grants');
          ctx.collapse();
        }
      },
    },
    zeroLine: 'Each active grant, what you asked for, and the next deadline show up here.',
  };
}

export function useFilesExpandedModel(
  ctx: ExpandedStencilContext,
  lib: SafeFilesLibraryState,
): MediaGalleryModel {
  const data = useMemoryPageData();
  const [lens, setLens] = useState<string>('all');
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const allItems: LibraryItem[] = flattenGroupedLibrary(lib.grouped);
  const face = filesFace(allItems);

  if (lib.loading) {
    return {
      loading: true,
      items: [],
      zeroLine: `Photos, spreadsheets, slides, and your ${PROOF_DOCS_COPY} are not uploaded yet.`,
    };
  }
  if (lib.error) {
    return {
      error: lib.error,
      items: [],
      zeroLine: `Photos, spreadsheets, slides, and your ${PROOF_DOCS_COPY} are not uploaded yet.`,
    };
  }

  const disciplineCounts = new Map<string, number>();
  for (const item of allItems) {
    const label = disciplineLabel(item.discipline);
    disciplineCounts.set(label, (disciplineCounts.get(label) ?? 0) + 1);
  }
  const topDisciplines = [...disciplineCounts.keys()].slice(0, 4);
  const filtered =
    lens === 'all'
      ? allItems
      : allItems.filter((item) => disciplineLabel(item.discipline) === lens);

  const isSummary = ctx.visibility === 'summary';
  const galleryItems: MediaGalleryModel['items'] = isSummary
    ? [...disciplineCounts.entries()].map(([label, count]) => ({
        id: `disc-${label}`,
        eyebrow: 'Files',
        title: label,
        meta: 'Summary view hides file names',
        metric: `${countText(count)} ${plural(count, 'file', 'files')}`,
        action: { id: 'upload', label: 'Upload', tone: 'outline' },
      }))
    : filtered.slice(0, 24).map((item, idx) => {
        const title = item.title?.trim() || 'Untitled file';
        const disc = disciplineLabel(item.discipline);
        const added = shortDate(item.createdAt);
        return {
          id: item.id || `file-${idx}`,
          eyebrow: disc,
          title,
          meta: added ? `Added ${added}` : 'From Files',
          metric: item.mimeType ? item.mimeType.split('/').pop()?.toUpperCase() || 'FILE' : 'FILE',
          action: { id: 'download', label: 'Download', tone: 'outline' },
        };
      });

  return {
    headline: face?.headline,
    statusPill: downloadError ? 'Download failed' : undefined,
    error: downloadError ?? undefined,
    lens:
      topDisciplines.length > 0
        ? {
            activeId: lens,
            chips: [
              { id: 'all', label: 'All files' },
              ...topDisciplines.map((d) => ({ id: d, label: d })),
            ],
          }
        : undefined,
    headerActions: [
      { id: 'upload', label: 'Upload', tone: 'primary' },
      { id: 'connect', label: 'Connect platform', tone: 'outline' },
    ],
    items: galleryItems,
    handlers: {
      onSelectChip: ({ groupId, chipId }) => {
        if (groupId === 'lens') setLens(chipId);
      },
      onAction: async ({ actionId, itemId }) => {
        if (actionId === 'upload') {
          if (data.addFile) {
            data.addFile();
          } else {
            data.edit(PROFILE_EDIT_TAB);
          }
          ctx.collapse();
        } else if (actionId === 'connect') {
          window.dispatchEvent(
            new CustomEvent('ml-open-connect-tools-modal', {
              detail: { source: 'memory-files-card' },
            }),
          );
        } else if (actionId === 'download' && itemId) {
          const match = allItems.find((i) => i.id === itemId);
          if (!match) return;
          setDownloadError(null);
          try {
            await downloadLibraryFile(match);
          } catch {
            setDownloadError('Could not download that file. Try again.');
          }
        }
      },
    },
    zeroLine: `Photos, spreadsheets, slides, and your ${PROOF_DOCS_COPY} are not uploaded yet.`,
  };
}
