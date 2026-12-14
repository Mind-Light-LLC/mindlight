/**
 * Expanded `dossier-split` model for the Declines card (`declines`).
 * Reads declined applications from `useGrantsPageData`, lets operators inspect funder
 * feedback and decision dates, log a review event via `grantsApi` + `grantAuditEventsApi`
 * (with human confirmation), or draft a feedback inquiry in the Side Portal. No em dashes.
 */
import { useMemo, useState } from 'react';
import { grantAuditEventsApi, grantsApi } from '@api';
import {
  compactSlotMoney,
  type DossierSplitModel,
  type ExpandedAction,
  type ExpandedStencilContext,
} from '@features/widgets';
import { useGrantsPageData } from '../../data/GrantsPageDataProvider';
import {
  applicationFunder,
  applicationTitle,
} from '../../../workspace-v2/portfolio/applicationDisplay';
import { applicationsInLens } from '../../../workspace-v2/portfolio/applicationsLensViews';
import { buildDeclineFeedbackDraft, launchGrantsSidePortalDraft } from './awardsSidePortal';
import { DECLINES_VIEW } from './faceModels';

function formatDecisionDate(raw: string | null | undefined): string {
  if (!raw) return 'Date not recorded';
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? raw : parsed.toISOString().slice(0, 10);
}

export function useDeclinesExpandedModel(ctx: ExpandedStencilContext): DossierSplitModel {
  const data = useGrantsPageData();
  const summaryOnly = ctx.visibility === 'summary';
  const now = useMemo(() => new Date(), []);

  const declined = useMemo(
    () => applicationsInLens(data.applications, DECLINES_VIEW, now),
    [data.applications, now],
  );

  const [selectedId, setSelectedId] = useState<string | null>(declined[0]?.id ?? null);
  const [loggedIds, setLoggedIds] = useState<Record<string, boolean>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const activeRow = useMemo(() => {
    const id = selectedId ?? declined[0]?.id ?? null;
    return declined.find((row) => row.id === id) ?? declined[0] ?? null;
  }, [declined, selectedId]);

  const items: DossierSplitModel['items'] = declined.map((row, idx) => {
    const ask =
      typeof row.amount_requested === 'number' && row.amount_requested > 0
        ? compactSlotMoney(row.amount_requested, 'pill')
        : 'Declined';
    return {
      id: row.id,
      title: summaryOnly ? `Declined grant ${idx + 1}` : applicationTitle(row),
      sub: summaryOnly
        ? formatDecisionDate(row.decision_date)
        : `${applicationFunder(row)} · ${formatDecisionDate(row.decision_date)}`,
      badge: ask,
    };
  });

  const detail: DossierSplitModel['detail'] = activeRow
    ? (() => {
        const title = applicationTitle(activeRow);
        const funder = applicationFunder(activeRow);
        const existingNotes = typeof activeRow.notes === 'string' ? activeRow.notes.trim() : '';
        const askLabel =
          typeof activeRow.amount_requested === 'number' && activeRow.amount_requested > 0
            ? compactSlotMoney(activeRow.amount_requested, 'header')
            : 'Amount not recorded';
        const actions: ExpandedAction[] = [];
        if (!summaryOnly) {
          actions.push({
            id: 'feedback-draft',
            label: 'Draft feedback inquiry',
            tone: 'primary',
          });
        }
        if (!ctx.readOnlyActor && !summaryOnly) {
          if (loggedIds[activeRow.id]) {
            actions.push({
              id: 'logged-done',
              label: 'Review logged',
              tone: 'done',
              disabled: true,
            });
          } else {
            actions.push({
              id: 'log-review',
              label: 'Log decline review',
              tone: 'outline',
              confirm: {
                prompt: `Record a next-cycle decline review entry for "${title}"?`,
                confirmLabel: 'Log review',
              },
            });
          }
        }
        return {
          eyebrow: summaryOnly ? 'Declined application' : funder,
          title: summaryOnly ? 'Declined grant' : title,
          subtitle: summaryOnly
            ? 'Decision recorded on your Grants record.'
            : existingNotes || 'No funder feedback notes recorded yet.',
          pairs: [
            { label: 'Decision date', value: formatDecisionDate(activeRow.decision_date) },
            { label: 'Amount asked', value: askLabel },
            { label: 'Outcome', value: 'Declined' },
            {
              label: 'Feedback',
              value: summaryOnly
                ? 'Restricted in summary view'
                : existingNotes
                  ? 'Recorded'
                  : 'None yet',
            },
          ],
          actions,
        };
      })()
    : null;

  return {
    headline: `${declined.length} declined`,
    statusPill: declined.length > 0 ? 'Next-cycle learning' : 'None recorded',
    loading: data.reads.applications.state === 'loading',
    error:
      errorMsg ??
      (data.reads.applications.state === 'failed'
        ? (data.reads.applications.error ?? 'Could not load declined applications.')
        : undefined),
    zeroLine: 'No declined applications on record.',
    listTitle: 'Declined applications',
    items,
    selectedId: activeRow?.id ?? null,
    detail,
    handlers: {
      onSelectItem: (itemId) => setSelectedId(itemId),
      onAction: async ({ actionId }) => {
        if (!activeRow) return;
        const title = applicationTitle(activeRow);
        const funder = applicationFunder(activeRow);
        const existingNotes = typeof activeRow.notes === 'string' ? activeRow.notes.trim() : '';

        if (actionId === 'feedback-draft' && !summaryOnly) {
          launchGrantsSidePortalDraft(
            buildDeclineFeedbackDraft({
              id: activeRow.id,
              title,
              funder,
              decisionDate: activeRow.decision_date ?? null,
              feedbackNote: existingNotes || null,
              nextCycleDate: null,
            }),
            ctx.collapse,
          );
          return;
        }
        if (actionId === 'log-review' && !ctx.readOnlyActor) {
          setErrorMsg(null);
          try {
            const note = existingNotes || 'Reviewed for next grant cycle.';
            const updateRes = await grantsApi.updateApplication(activeRow.id, { notes: note });
            if (updateRes.error) {
              throw new Error(String(updateRes.error.message ?? 'Could not save review note.'));
            }
            await grantAuditEventsApi.recordEvent({
              application_id: activeRow.id,
              nonprofit_id: data.nonprofitId,
              event_type: 'edit',
              summary: `Logged decline learning for ${title}.`,
            });
            setLoggedIds((prev) => ({ ...prev, [activeRow.id]: true }));
            data.retry();
            ctx.onDataMutated?.(['declines', 'audit']);
          } catch (err) {
            setErrorMsg(err instanceof Error ? err.message : 'Could not log decline review.');
          }
        }
      },
    },
  };
}
