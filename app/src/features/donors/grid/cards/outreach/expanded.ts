/**
 * Expanded stencil model hooks for the Outreach group (`outreach` creator-studio,
 * `thanks` action-queue, `automations` creator-studio). Preserves the human approval
 * gate on outbound donor outreach (`useOutreachApprovals`) and honors summary visibility.
 */
import { useCallback, useMemo, useState } from 'react';
import { useAuth } from '@contexts/AuthContext';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { clampStencilText, compactSlotMoney } from '@features/widgets';
import type {
  ActionQueueModel,
  CreatorStudioModel,
  ExpandedAction,
  ExpandedActionEvent,
  ExpandedChipEvent,
  ExpandedStencilContext,
} from '@features/widgets';
import {
  buildDonorLiveDraftPayload,
  pushDraftToSidePortal,
} from '../../../donor-attention/donorSidePortalBridge';
import { describeRule } from '../../../donor-automations/automationCatalog';
import { describeLastChecked } from '../../../donor-automations/automationModel';
import { useDonorAutomations } from '../../../donor-automations/useDonorAutomations';
import { formatRelativeTime } from '../../../donor-outreach-log/outreachTime';
import { useOutreachActivity } from '../../../donor-outreach-log/useOutreachActivity';
import { useOutreachApprovals } from '../../../donor-outreach-log/useOutreachApprovals';
import { useDonorCardData } from '../../data/DonorCardData';
import { useDonorsPage } from '../../data/cardHost';

const MAX_DRAFT_CHIPS = 8;
const MAX_THANKS_ROWS = 40;
const MAX_RULE_CHIPS = 8;

export function useOutreachExpanded(ctx: ExpandedStencilContext): CreatorStudioModel {
  const { nonprofitId, asOf } = useDonorCardData();
  const { outreachState } = useDonorsPage();
  const workspace = useWorkspace();
  const { user } = useAuth();
  const canApprove = Boolean(workspace.isAdminOrFounder) && !ctx.readOnlyActor;
  const userId = user?.id ?? null;

  const approvals = useOutreachApprovals(nonprofitId, userId);
  const activity = useOutreachActivity(nonprofitId);

  const [mode, setMode] = useState<'waiting' | 'sent'>(
    outreachState === 'sent' ? 'sent' : 'waiting',
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const waiting = approvals.items;
  const sent = useMemo(
    () => activity.items.filter((i) => i.status === 'sent' || i.status === 'approved'),
    [activity.items],
  );

  const selectedDraft = useMemo(
    () => waiting.find((item) => item.id === selectedId) ?? waiting[0] ?? null,
    [selectedId, waiting],
  );
  const selectedSent = useMemo(
    () => sent.find((item) => item.id === selectedId) ?? sent[0] ?? null,
    [selectedId, sent],
  );

  const onSelectChip = useCallback((ev: ExpandedChipEvent) => {
    if (ev.groupId === 'lens' || ev.groupId === 'queue-mode') {
      if (ev.chipId === 'waiting' || ev.chipId === 'sent') {
        setMode(ev.chipId);
        setSelectedId(null);
      }
      return;
    }
    if (ev.groupId === 'draft-select') {
      setSelectedId(ev.chipId);
    }
  }, []);

  const onAction = useCallback(
    async (ev: ExpandedActionEvent) => {
      if (!selectedDraft) return;
      if (ev.actionId === 'approve-send' && canApprove) {
        await approvals.approve(selectedDraft);
        ctx.onDataMutated?.(['outreach', 'automations']);
      } else if (ev.actionId === 'reject-draft' && canApprove) {
        await approvals.reject(selectedDraft);
        ctx.onDataMutated?.(['outreach', 'automations']);
      }
    },
    [approvals, canApprove, ctx, selectedDraft],
  );

  const isSummary = ctx.visibility === 'summary';
  const draftOptions = isSummary
    ? []
    : (mode === 'waiting' ? waiting : sent).slice(0, MAX_DRAFT_CHIPS).map((item) => ({
        id: item.id,
        label: clampStencilText(
          'subject' in item ? (item.subject ?? item.title) : item.statusLabel,
          'chip',
        ),
      }));

  const fields: Array<CreatorStudioModel['fields'][number]> = [
    {
      id: 'queue-mode',
      label: 'Queue view',
      options: [
        { id: 'waiting', label: `Waiting (${waiting.length})` },
        { id: 'sent', label: `Sent (${sent.length})` },
      ],
      activeId: mode,
    },
  ];
  if (draftOptions.length > 0) {
    fields.push({
      id: 'draft-select',
      label: mode === 'waiting' ? 'Pending draft' : 'Recent send',
      options: draftOptions,
      activeId:
        mode === 'waiting'
          ? (selectedDraft?.id ?? draftOptions[0].id)
          : (selectedSent?.id ?? draftOptions[0].id),
    });
  }

  const nowMs = asOf.getTime();
  const recipientTarget = selectedDraft
    ? (selectedDraft.audienceLabel ?? selectedDraft.recipient ?? 'selected donor')
    : 'selected donor';

  const preview: CreatorStudioModel['preview'] = isSummary
    ? {
        tag: 'Summary view',
        title: `${waiting.length} waiting on approval`,
        subtitle: `${sent.length} recently sent. Recipient details are hidden in summary view.`,
        facts: [
          { label: 'Waiting', value: String(waiting.length) },
          { label: 'Sent', value: String(sent.length) },
        ],
      }
    : mode === 'waiting' && selectedDraft
      ? {
          tag: selectedDraft.kindLabel,
          title: clampStencilText(selectedDraft.subject ?? selectedDraft.title, 'rowTitle'),
          subtitle: clampStencilText(
            `To ${recipientTarget}. ${approvals.notice ?? 'Human approval is required before any message sends.'}`,
            'calloutNote',
          ),
          facts: [
            { label: 'Audience', value: clampStencilText(recipientTarget, 'chip') },
            {
              label: 'Created',
              value: formatRelativeTime(selectedDraft.createdAt, nowMs) || 'Recently',
            },
            {
              label: 'Origin',
              value: clampStencilText(selectedDraft.origin?.label ?? 'Manual draft', 'chip'),
            },
          ],
        }
      : {
          tag: mode === 'sent' ? 'Sent log' : 'Approval queue',
          title:
            mode === 'sent' && selectedSent
              ? clampStencilText(selectedSent.statusLabel, 'rowTitle')
              : 'Nothing waiting on approval',
          subtitle:
            mode === 'sent' && selectedSent
              ? `Recorded ${formatRelativeTime(selectedSent.occurredAt, nowMs)} by ${selectedSent.actorName ?? 'team member'}.`
              : 'All drafted donor messages have been reviewed.',
          facts: [
            { label: 'Waiting', value: String(waiting.length) },
            { label: 'Sent', value: String(sent.length) },
          ],
        };

  const actions: ExpandedAction[] = [];
  if (!isSummary && mode === 'waiting' && selectedDraft && canApprove) {
    const busy = approvals.busyId === selectedDraft.id;
    actions.push(
      {
        id: 'approve-send',
        label: busy ? 'Sending...' : 'Approve and send',
        tone: 'primary',
        disabled: busy,
        confirm: {
          prompt: `Approve and send "${selectedDraft.subject ?? selectedDraft.title}" to ${recipientTarget}?`,
          confirmLabel: 'Approve and send',
        },
      },
      {
        id: 'reject-draft',
        label: 'Reject draft',
        tone: 'outline',
        disabled: busy,
        confirm: {
          prompt: `Reject "${selectedDraft.subject ?? selectedDraft.title}" and remove it from the send queue?`,
          confirmLabel: 'Reject draft',
        },
      },
    );
  }

  return {
    headline: `${waiting.length.toLocaleString('en-US')} waiting`,
    statusPill: canApprove ? 'Approver' : 'Review only',
    handlers: { onSelectChip, onAction },
    loading: approvals.loading && waiting.length === 0 && activity.loading,
    error: approvals.error ?? activity.error ?? undefined,
    fields,
    preview,
    actions,
    zeroLine: 'No donor outreach drafts or sends on record yet.',
  };
}

export function useThanksExpanded(ctx: ExpandedStencilContext): ActionQueueModel {
  const { people, orgName } = useDonorCardData();
  const openList = people.thankYousOpen;

  const onAction = useCallback(
    (ev: ExpandedActionEvent) => {
      if (ev.actionId !== 'draft-thanks' || !ev.itemId) return;
      const donor = openList.find((d) => String(d.id) === ev.itemId);
      if (!donor) return;
      const payload = buildDonorLiveDraftPayload({
        donor,
        orgName,
        mode: 'note',
        stewardshipKind: 'thank_you',
      });
      pushDraftToSidePortal(payload, { openPortal: true, closeModal: true });
      ctx.collapse();
    },
    [ctx, openList, orgName],
  );

  const rows =
    ctx.visibility === 'summary'
      ? []
      : openList.slice(0, MAX_THANKS_ROWS).map((donor) => {
          const d = donor.daysSinceLastGift;
          const when = d == null ? 'Recent gift' : d === 0 ? 'Gave today' : `Gave ${d}d ago`;
          return {
            id: String(donor.id),
            primary: clampStencilText(donor.name?.trim() || 'Anonymous', 'rowTitle'),
            secondary: clampStencilText(`${when} · not yet thanked in Mind Light`, 'rowTitle'),
            chip: 'To thank',
            amount: compactSlotMoney(donor.totalGiven ?? 0, 'pill'),
            actions: [{ id: 'draft-thanks', label: 'Draft thank-you', tone: 'primary' as const }],
          };
        });

  return {
    headline: `${openList.length.toLocaleString('en-US')} to thank`,
    statusPill: openList.length === 0 ? 'All thanked' : 'Waiting on you',
    handlers: { onAction },
    loading: people.loading && people.donors.length === 0,
    error: people.error ?? undefined,
    kpis: [
      { label: 'Unthanked', value: openList.length.toLocaleString('en-US') },
      { label: 'Recent givers', value: people.thankYous.length.toLocaleString('en-US') },
    ],
    rows,
    zeroLine:
      ctx.visibility === 'summary'
        ? `${openList.length} recent donors are waiting on a thank-you note. Names are hidden in summary view.`
        : 'Every recent gift has been thanked in Mind Light.',
  };
}

export function useAutomationsExpanded(ctx: ExpandedStencilContext): CreatorStudioModel {
  const { nonprofitId, donations, asOf } = useDonorCardData();
  const auto = useDonorAutomations(nonprofitId, donations, { evaluate: true });
  const [selectedRuleId, setSelectedRuleId] = useState<string | null>(null);

  const selected = useMemo(
    () => auto.rules.find((r) => r.id === selectedRuleId) ?? auto.rules[0] ?? null,
    [auto.rules, selectedRuleId],
  );

  const onSelectChip = useCallback((ev: ExpandedChipEvent) => {
    if (ev.groupId === 'rule-select') setSelectedRuleId(ev.chipId);
  }, []);

  const onAction = useCallback(
    async (ev: ExpandedActionEvent) => {
      if (!selected) return;
      if (ev.actionId === 'toggle-rule') {
        await auto.toggleRule(selected);
        ctx.onDataMutated?.(['automations', 'outreach']);
      } else if (ev.actionId === 'remove-rule') {
        await auto.removeRule(selected);
        setSelectedRuleId(null);
        ctx.onDataMutated?.(['automations']);
      }
    },
    [auto, ctx, selected],
  );

  const activeCount = auto.rules.filter((r) => r.is_active).length;
  const matchCount = selected ? (auto.matchesByRule[selected.id]?.length ?? 0) : 0;

  const fields: CreatorStudioModel['fields'] =
    auto.rules.length > 0
      ? [
          {
            id: 'rule-select',
            label: 'Stewardship rule',
            options: auto.rules.slice(0, MAX_RULE_CHIPS).map((r) => ({
              id: r.id,
              label: clampStencilText(r.name, 'chip'),
            })),
            activeId: selected?.id ?? auto.rules[0].id,
          },
        ]
      : [];

  const actions: ExpandedAction[] = selected
    ? [
        {
          id: 'toggle-rule',
          label: selected.is_active ? 'Pause rule' : 'Enable rule',
          tone: 'primary',
        },
        {
          id: 'remove-rule',
          label: 'Delete rule',
          tone: 'outline',
          confirm: {
            prompt: `Delete automation rule "${selected.name}"?`,
            confirmLabel: 'Delete rule',
          },
        },
      ]
    : [];

  return {
    headline: `${activeCount} active`,
    statusPill: `${auto.rules.length} ${auto.rules.length === 1 ? 'rule' : 'rules'}`,
    handlers: { onSelectChip, onAction },
    loading: auto.loading && auto.rules.length === 0,
    error: auto.error || undefined,
    fields,
    preview: selected
      ? {
          tag: selected.is_active ? 'Active rule' : 'Paused',
          title: clampStencilText(selected.name, 'rowTitle'),
          subtitle: clampStencilText(
            describeRule(selected.trigger_kind, selected.trigger_config, selected.action_kind),
            'calloutNote',
          ),
          facts: [
            { label: 'Matches now', value: String(matchCount) },
            { label: 'Last checked', value: describeLastChecked(selected.last_evaluated_at, asOf) },
            { label: 'Donors scanned', value: auto.donorCount.toLocaleString('en-US') },
          ],
        }
      : {
          tag: 'No rules',
          title: 'No donor automation rules yet',
          subtitle: 'Create a rule to draft stewardship notes when gifts match your criteria.',
          facts: [{ label: 'Donors on file', value: auto.donorCount.toLocaleString('en-US') }],
        },
    actions,
    zeroLine: 'No donor automation rules are configured yet.',
  };
}
