/**
 * Expanded `media-gallery` model for the Answer Library card (`library`).
 * Reads current and historical approved answers from `useGrantsPageData`, supports
 * filtering (`Current | History | All`), retiring/archiving answers via `grantsApi`
 * (with human confirmation), and tailoring answers in the Side Portal. No em dashes.
 */
import { useMemo, useState } from 'react';
import type { ExpandedAction, ExpandedStencilContext, MediaGalleryModel } from '@features/widgets';
import { useGrantsPageData } from '../../data/GrantsPageDataProvider';
import type { AnswerLibraryEntry } from '../../../workspace-v2/portfolio/answerLibraryModel';
import { buildTailoredBoilerplateDraft, launchLibrarySidePortalDraft } from './librarySidePortal';

type LibraryLens = 'current' | 'history' | 'all';

function wordCountOf(entry: AnswerLibraryEntry): number {
  if (typeof entry.wordCount === 'number' && entry.wordCount > 0) return entry.wordCount;
  const trimmed = entry.text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

export function useLibraryExpandedModel(ctx: ExpandedStencilContext): MediaGalleryModel {
  const data = useGrantsPageData();
  const summaryOnly = ctx.visibility === 'summary';
  const [lens, setLens] = useState<LibraryLens>('current');

  const { current: currentEntries, history: historyEntries } = data.library;
  const entries = useMemo<AnswerLibraryEntry[]>(() => {
    if (lens === 'history') return historyEntries;
    if (lens === 'all') return [...currentEntries, ...historyEntries];
    return currentEntries;
  }, [currentEntries, historyEntries, lens]);

  const byId = useMemo(() => new Map(entries.map((entry) => [entry.id, entry])), [entries]);

  const items: MediaGalleryModel['items'] = entries.map((entry, idx) => {
    const words = wordCountOf(entry);
    const reuses = entry.reuseCount ?? 0;
    const statusLabel = entry.supersededAt
      ? 'Archived'
      : entry.stale
        ? 'Review (>6 mo)'
        : 'Approved';
    const action: ExpandedAction = {
      id: 'tailor',
      label: 'Tailor with Phil',
      tone: 'primary',
      disabled: summaryOnly,
    };

    return {
      id: entry.id,
      eyebrow: statusLabel,
      title: summaryOnly ? `Approved answer ${idx + 1}` : entry.label,
      meta: summaryOnly
        ? `${words} words`
        : `${words} words · ${reuses} ${reuses === 1 ? 'reuse' : 'reuses'}`,
      metric: `${reuses} uses`,
      action,
    };
  });

  const leadEntry = entries[0] ?? null;

  return {
    headline: `${data.library.current.length} current`,
    statusPill:
      data.library.history.length > 0 ? `${data.library.history.length} archived` : 'Up to date',
    loading: data.reads.library.state === 'loading',
    error:
      data.reads.library.state === 'failed'
        ? (data.reads.library.error ?? 'Could not load the Answer Library.')
        : undefined,
    zeroLine: 'No saved answers in the Answer Library yet.',
    lens: {
      activeId: lens,
      chips: [
        { id: 'current', label: 'Current' },
        { id: 'history', label: 'History' },
        { id: 'all', label: 'All' },
      ],
    },
    headerActions: [
      ...(leadEntry && !summaryOnly
        ? [{ id: 'tailor-lead', label: 'Tailor top answer', tone: 'outline' as const }]
        : []),
      { id: 'open-playbooks', label: 'Grant Guide', tone: 'quiet' },
    ],
    items,
    handlers: {
      onSelectChip: ({ groupId, chipId }) => {
        if (groupId === 'lens') setLens(chipId as LibraryLens);
      },
      onAction: ({ actionId, itemId }) => {
        if (actionId === 'open-playbooks') {
          ctx.open('playbooks');
          return;
        }
        const target =
          actionId === 'tailor-lead' ? leadEntry : itemId ? (byId.get(itemId) ?? null) : null;
        if (!target || summaryOnly) return;
        launchLibrarySidePortalDraft(
          buildTailoredBoilerplateDraft({
            id: target.id,
            label: target.label,
            text: target.text,
            category: target.supersededAt ? 'Historical' : 'Approved',
            sourceTag: 'Answer Library',
          }),
          ctx.collapse,
        );
      },
    },
  };
}
