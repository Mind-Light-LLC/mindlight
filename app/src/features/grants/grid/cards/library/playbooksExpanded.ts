/**
 * Expanded `dossier-split` model for the Grant Guide card (`playbooks`).
 * Reads published grant playbooks via `useGrantPlaybooksRead`, lets operators inspect
 * standing guidance and pre-submission readiness rules, and launches a Pre-Submission
 * Grant Readiness Review in the Side Portal. No em dashes.
 */
import { useMemo, useState } from 'react';
import type { DossierSplitModel, ExpandedAction, ExpandedStencilContext } from '@features/widgets';
import { useGrantsPageData } from '../../data/GrantsPageDataProvider';
import { useGrantPlaybooksRead } from './libraryReads';
import { buildGrantReadinessDraft, launchLibrarySidePortalDraft } from './librarySidePortal';

const READINESS_ITEMS = [
  '501(c)(3) determination letter verified',
  'Board list and affiliations attached',
  'Budget match verified against narrative',
  'Human sign-off recorded before submission',
] as const;

function shortDate(iso: string | null | undefined): string {
  if (!iso) return 'Not dated';
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? iso : parsed.toISOString().slice(0, 10);
}

export function usePlaybooksExpandedModel(ctx: ExpandedStencilContext): DossierSplitModel {
  const data = useGrantsPageData();
  const playbooksRead = useGrantPlaybooksRead(data.nonprofitId);
  const summaryOnly = ctx.visibility === 'summary';
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const playbooks = playbooksRead.playbooks;
  const activePlaybook = useMemo(() => {
    const id = selectedId ?? playbooks[0]?.id ?? null;
    return playbooks.find((pb) => pb.id === id) ?? playbooks[0] ?? null;
  }, [playbooks, selectedId]);

  const items: DossierSplitModel['items'] = playbooks.map((pb, idx) => ({
    id: pb.id,
    title: summaryOnly ? `Grant playbook ${idx + 1}` : pb.title,
    sub: summaryOnly ? `v${pb.version}` : `${pb.slug} · Updated ${shortDate(pb.updated_at)}`,
    badge: pb.is_active ? `v${pb.version}` : 'Archived',
  }));

  const detail: DossierSplitModel['detail'] = activePlaybook
    ? (() => {
        const actions: ExpandedAction[] = [];
        if (!summaryOnly) {
          actions.push({
            id: 'readiness-review',
            label: 'Readiness review',
            tone: 'primary',
          });
        }
        actions.push({ id: 'open-library', label: 'Answer Library', tone: 'quiet' });
        return {
          eyebrow: activePlaybook.is_active ? 'Active guidance' : 'Archived guidance',
          title: summaryOnly ? 'Published grant playbook' : activePlaybook.title,
          subtitle: summaryOnly
            ? 'Standing grant guidance for your organization.'
            : activePlaybook.body.trim().slice(0, 180) || 'Standing grant rules on record.',
          pairs: [
            { label: 'Version', value: `v${activePlaybook.version}` },
            { label: 'Status', value: activePlaybook.is_active ? 'Active' : 'Archived' },
            { label: 'Updated', value: shortDate(activePlaybook.updated_at) },
            { label: 'Readiness checks', value: `${READINESS_ITEMS.length} required` },
          ],
          actions,
        };
      })()
    : null;

  return {
    headline: `${playbooks.length} guides`,
    statusPill: playbooks.some((pb) => pb.is_active) ? 'Active' : 'Draft',
    loading: playbooksRead.state === 'loading',
    error: playbooksRead.state === 'failed' ? 'Could not load grant playbooks.' : undefined,
    zeroLine: 'No grant guidance or playbooks published yet.',
    listTitle: 'Grant Guide',
    items,
    selectedId: activePlaybook?.id ?? null,
    detail,
    handlers: {
      onSelectItem: (itemId) => setSelectedId(itemId),
      onAction: ({ actionId }) => {
        if (actionId === 'open-library') {
          ctx.open('library');
          return;
        }
        if (actionId === 'readiness-review' && !summaryOnly) {
          const activeLabel = activePlaybook
            ? `${activePlaybook.title} · v${activePlaybook.version}`
            : null;
          launchLibrarySidePortalDraft(
            buildGrantReadinessDraft({
              nonprofitId: data.nonprofitId,
              checkedLabels: [READINESS_ITEMS[0]],
              uncheckedLabels: [...READINESS_ITEMS.slice(1)],
              standingRuleNote: '',
              activePlaybookLabel: activeLabel,
            }),
            ctx.collapse,
          );
        }
      },
    },
  };
}
