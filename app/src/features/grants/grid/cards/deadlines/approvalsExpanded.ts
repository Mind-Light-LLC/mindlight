/**
 * Expanded `action-queue` model for the "Waiting for sign-off" card (`approvals`).
 * Preserves the named human approval gate (`confirm` before every governed write) and
 * reviewer permission check (`viewer.canSignOff` + `readOnlyActor`). Routes sign-off
 * decisions to `grantApprovalsApi.recordEvent` + `grantsApi.updateApplication`, and
 * funder cover emails to `assistantActions.execute('mailer-send', ...)` or Side Portal.
 * No em dashes.
 */
import { useMemo, useState } from 'react';
import { api, assistantActions, grantApprovalsApi, grantsApi, type ReviewerRole } from '@api';
import { useAuth } from '@contexts/AuthContext';
import {
  compactSlotMoney,
  type ActionQueueModel,
  type ExpandedAction,
  type ExpandedStencilContext,
} from '@features/widgets';
import { useGrantsPageData } from '../../data/GrantsPageDataProvider';
import { useGrantsOpenLink } from '../../openLink';
import {
  applicationFunder,
  applicationTitle,
  type EnrichedApplicationRow,
} from '../../../workspace-v2/portfolio/applicationDisplay';
import { isOpenStatus, toDisplayStatus } from '../../../workspace-v2/portfolio/statusModel';
import {
  ROLE_OPTIONS,
  composeCoverEmail,
  resolveApprovalsSigner,
  resolveFunderRel,
  useOptionalWorkspaceData,
} from '../../workbench/approvalsCoverEmail';
import { openGrantSidePortalDraft } from '../../workbench/grantSidePortalBridge';

type LocalDecision = 'approved' | 'changes_requested';

const sessionUid = async (): Promise<string | null> =>
  (await api?.supabase?.auth?.getUser?.().catch(() => null))?.data?.user?.id?.trim() || null;

function formatAskAmount(row: EnrichedApplicationRow): string {
  const raw = row.amount_requested;
  return typeof raw === 'number' && Number.isFinite(raw) && raw > 0
    ? compactSlotMoney(raw, 'header')
    : 'Amount TBD';
}

export function useApprovalsExpandedModel(ctx: ExpandedStencilContext): ActionQueueModel {
  const data = useGrantsPageData();
  const { onOpenGrant } = useGrantsOpenLink();
  const ws = useOptionalWorkspaceData();
  const auth = useAuth() as { user?: unknown; profile?: unknown };
  const canSignOff = data.viewer.canSignOff && !ctx.readOnlyActor;
  const summaryOnly = ctx.visibility === 'summary';

  const [reviewerRole, setReviewerRole] = useState<ReviewerRole>('executive');
  const [decisions, setDecisions] = useState<Record<string, LocalDecision>>({});
  const [stagedEmails, setStagedEmails] = useState<Record<string, boolean>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const signer = useMemo(
    () => resolveApprovalsSigner(reviewerRole, data.roster, ws, auth),
    [auth, data.roster, reviewerRole, ws],
  );

  const candidates = useMemo(() => {
    const awaiting = data.applications.filter(
      (r) =>
        (Boolean(r.phil_drafted_at?.length) || toDisplayStatus(r.status).key === 'in_review') &&
        !r.approved_at?.length,
    );
    return awaiting.length > 0
      ? awaiting
      : data.applications
          .filter((r) => isOpenStatus(r.status) && toDisplayStatus(r.status).key === 'drafting')
          .slice(0, 3);
  }, [data.applications]);

  const rowById = useMemo(() => new Map(candidates.map((row) => [row.id, row])), [candidates]);

  const handleDecision = async (row: EnrichedApplicationRow, decision: LocalDecision) => {
    if (!canSignOff) return;
    const prior = decisions[row.id];
    setErrorMsg(null);
    setDecisions((prev) => ({ ...prev, [row.id]: decision }));
    try {
      const uid = await sessionUid();
      const ev = await grantApprovalsApi.recordEvent({
        application_id: row.id,
        nonprofit_id: data.nonprofitId,
        reviewer_role: reviewerRole,
        decision,
        note: decision === 'changes_requested' ? 'Revision requested.' : null,
        actor_id: uid ?? 'session-reviewer',
      });
      if (ev.error) throw new Error(ev.error.message);
      const isApp = decision === 'approved';
      const up = await grantsApi.updateApplication(row.id, {
        approved_at: isApp ? new Date().toISOString() : null,
        ...(isApp && uid ? { approved_by_user: uid } : {}),
        status: isApp ? 'in_review' : 'in_progress',
      });
      if (up.error) throw new Error(String(up.error.message ?? 'Sign-off write failed'));
      data.retry();
      ctx.onDataMutated?.(['approvals', 'applications', 'deadlines']);
    } catch (err) {
      setDecisions((prev) => {
        const next = { ...prev };
        if (prior === undefined) delete next[row.id];
        else next[row.id] = prior;
        return next;
      });
      setErrorMsg(err instanceof Error ? err.message : 'Could not record sign-off decision.');
    }
  };

  const handleCoverEmail = async (row: EnrichedApplicationRow) => {
    const { draft, rel, title, funder, hasFunder } = composeCoverEmail(row, '', signer);
    const to = rel.contactEmail;
    if (!to) {
      openGrantSidePortalDraft(draft, ctx.collapse);
      return;
    }
    const recipient = rel.contactName || (hasFunder ? funder : to);
    setErrorMsg(null);
    try {
      const uid = await sessionUid();
      const payload = {
        title: `Submission Cover Email: ${title}`,
        audienceLabel: recipient,
        subject: draft.subject,
        messages: [{ to, name: recipient, subject: draft.subject, body: draft.fallbackBody }],
      };
      const meta = {
        userId: uid ?? undefined,
        userName: signer.name || undefined,
        assistantKey: 'grants' as const,
      };
      const res = await assistantActions.execute('mailer-send', payload, data.nonprofitId, meta);
      if (!res.success) {
        setErrorMsg(res.message || 'Could not stage funder cover email.');
        return;
      }
      setStagedEmails((prev) => ({ ...prev, [row.id]: true }));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not stage funder cover email.');
    }
  };

  const roleLabel = ROLE_OPTIONS.find(([key]) => key === reviewerRole)?.[1] ?? 'Executive';
  const approvedCount = Object.values(decisions).filter((d) => d === 'approved').length;

  const rows: ActionQueueModel['rows'] = candidates.map((row) => {
    const title = applicationTitle(row);
    const funder = applicationFunder(row);
    const rel = resolveFunderRel(row);
    const dec = decisions[row.id];
    const chip =
      dec === 'approved'
        ? 'Approved'
        : dec === 'changes_requested'
          ? 'Revision req.'
          : 'Awaiting sign-off';

    const actions: ExpandedAction[] = [];
    if (dec === 'approved') {
      actions.push({ id: 'approved-done', label: 'Approved', tone: 'done', disabled: true });
    } else if (canSignOff) {
      actions.push(
        {
          id: 'approve',
          label: 'Approve',
          tone: 'primary',
          confirm: {
            prompt: `Approve "${title}" (${formatAskAmount(row)}) for submission as ${roleLabel}?`,
            confirmLabel: 'Approve',
          },
        },
        {
          id: 'revise',
          label: 'Request revision',
          tone: 'outline',
          confirm: {
            prompt: `Request revision on "${title}" and return it to drafting?`,
            confirmLabel: 'Request revision',
          },
        },
      );
    }

    if (!summaryOnly && !ctx.readOnlyActor) {
      actions.push({
        id: 'open-grant-workspace',
        label: 'Open grant workspace',
        tone: 'outline',
      });
      if (stagedEmails[row.id]) {
        actions.push({ id: 'email-done', label: 'Email staged', tone: 'done', disabled: true });
      } else if (rel.contactEmail) {
        const recipient = rel.contactName || funder;
        actions.push({
          id: 'cover-email',
          label: 'Stage cover email',
          tone: 'quiet',
          confirm: {
            prompt: `Stage submission cover email to ${recipient} (${rel.contactEmail}) for "${title}"?`,
            confirmLabel: 'Stage email',
          },
        });
      } else {
        actions.push({ id: 'cover-email', label: 'Draft cover email', tone: 'quiet' });
      }
    }

    const secondary = summaryOnly
      ? toDisplayStatus(row.status).label
      : [funder, rel.contactName].filter(Boolean).join(' · ');

    return {
      id: row.id,
      primary: summaryOnly ? 'Draft awaiting sign-off' : title,
      secondary,
      chip,
      amount: formatAskAmount(row),
      handoffNote: !canSignOff ? 'Leadership signs off' : undefined,
      actions,
    };
  });

  return {
    headline: `${candidates.length} waiting`,
    statusPill: canSignOff ? roleLabel : 'View only',
    loading: data.reads.applications.state === 'loading',
    error:
      errorMsg ??
      (data.reads.applications.state === 'failed'
        ? (data.reads.applications.error ?? 'Could not load applications awaiting sign-off.')
        : undefined),
    zeroLine: 'No grant drafts are currently waiting for human sign-off.',
    lens: canSignOff
      ? {
          activeId: reviewerRole,
          chips: ROLE_OPTIONS.map(([key, label]) => ({ id: key, label })),
        }
      : undefined,
    headerActions:
      candidates[0] && !summaryOnly
        ? [
            {
              id: 'open-grant-workspace',
              label: 'Open grant workspace',
              tone: 'outline',
            },
          ]
        : undefined,
    kpis: [
      { label: 'Awaiting sign-off', value: String(candidates.length) },
      { label: 'Signed off now', value: String(approvedCount) },
      { label: 'Reviewer role', value: canSignOff ? roleLabel : 'Leadership only' },
    ],
    rows,
    handlers: {
      onSelectChip: ({ groupId, chipId }) => {
        if (groupId === 'lens') setReviewerRole(chipId as ReviewerRole);
      },
      onAction: async ({ actionId, itemId }) => {
        if (actionId === 'open-grant-workspace') {
          const targetId = itemId ?? candidates[0]?.id;
          if (targetId && !summaryOnly) {
            ctx.collapse();
            onOpenGrant(targetId, 'export');
          }
          return;
        }
        if (!itemId) return;
        const row = rowById.get(itemId);
        if (!row) return;
        if (actionId === 'approve') await handleDecision(row, 'approved');
        else if (actionId === 'revise') await handleDecision(row, 'changes_requested');
        else if (actionId === 'cover-email') await handleCoverEmail(row);
      },
    },
  };
}
