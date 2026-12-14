/**
 * Expanded stencil model for the Phil `chats` card ("Your chats", cited Web and SMS dossier).
 * Uses `dossier-split` (`wide`) with `detail.chat` showing real user prompts, Phil replies,
 * channel/time metadata, and source citations, plus governed job cancellation for active runs.
 */
import { useState } from 'react';
import type { DossierSplitModel, ExpandedAction, ExpandedStencilContext } from '@features/widgets';
import { workingChipLabel } from './philActionCardFaces';
import { usePhilCardsRuntime } from './philCardsRuntime';
import { cancellableJobIdOf, clip, formatWhen } from './philPageModel';

interface ChatDossierEntry {
  readonly id: string;
  readonly kind: 'working' | 'conv' | 'turn';
  readonly channelGroup: 'web' | 'sms' | 'working';
  readonly title: string;
  readonly sub: string;
  readonly badge: string;
  readonly eyebrow: string;
  readonly subtitle: string;
  readonly pairs: readonly { readonly label: string; readonly value: string }[];
  readonly chat?: {
    readonly userMessage: string;
    readonly userMeta: string;
    readonly philMessage: string;
    readonly citations: readonly string[];
  };
  readonly convId?: string;
  readonly jobId?: string;
}

function classifyChannel(channel: string): 'web' | 'sms' {
  const lower = channel.trim().toLowerCase();
  if (
    lower.includes('sms') ||
    lower.includes('imessage') ||
    lower.includes('whatsapp') ||
    lower.includes('text')
  ) {
    return 'sms';
  }
  return 'web';
}

export function useChatsExpandedModel(ctx: ExpandedStencilContext): DossierSplitModel {
  const { data, now } = usePhilCardsRuntime();
  const [lens, setLens] = useState<'all' | 'web' | 'sms' | 'working'>('all');
  const [selectedId, setSelectedId] = useState<string | null>(ctx.initialFilter?.item ?? null);

  if (data.ledger.kind === 'loading' && data.conversations.loading) {
    return {
      loading: true,
      listTitle: 'Your chats',
      items: [],
      selectedId: null,
      detail: null,
      zeroLine: 'No conversations yet. Ask Phil anything from your record.',
    };
  }
  if (data.ledger.kind === 'error' && data.conversations.error) {
    return {
      error: 'Could not load your conversations right now.',
      listTitle: 'Your chats',
      items: [],
      selectedId: null,
      detail: null,
      zeroLine: 'No conversations yet. Ask Phil anything from your record.',
    };
  }

  const isSummary = ctx.visibility === 'summary';
  if (isSummary) {
    const summaryItems = [
      {
        id: 'sum-working',
        title: 'Operating now',
        sub: 'Live Phil jobs',
        badge: String(data.working.length),
      },
      {
        id: 'sum-convs',
        title: 'Recent chats',
        sub: 'Web and SMS conversations',
        badge: String(data.conversations.rows.length),
      },
    ];
    const activeSummary = summaryItems.find((i) => i.id === selectedId) ?? summaryItems[0];
    return {
      headline: `${data.conversations.rows.length} chats`,
      statusPill: `${data.working.length} operating`,
      headerActions: [{ id: 'open-phil', label: 'Open Phil chat', tone: 'primary' }],
      listTitle: 'Conversations summary',
      items: summaryItems,
      selectedId: activeSummary.id,
      detail: {
        eyebrow: 'Summary view',
        title: activeSummary.title,
        subtitle: 'Summary view hides conversation text and citations.',
        pairs: [
          { label: 'Operating jobs', value: String(data.working.length) },
          { label: 'Recent chats', value: String(data.conversations.rows.length) },
        ],
        actions: [{ id: 'open-phil', label: 'Open Phil chat', tone: 'primary' }],
      },
      handlers: {
        onSelectItem: setSelectedId,
        onAction: ({ actionId }) => {
          if (actionId === 'open-phil') {
            window.dispatchEvent(new CustomEvent('open-phil', { detail: {} }));
            ctx.collapse();
          }
        },
      },
      zeroLine: 'No conversations yet. Ask Phil anything from your record.',
    };
  }

  const entries: ChatDossierEntry[] = [
    ...data.working.map((row): ChatDossierEntry => ({
      id: `working:${row.id}`,
      kind: 'working',
      channelGroup: 'working',
      title: row.title,
      sub: row.note ?? 'Phil is actively operating on this task',
      badge: workingChipLabel(row),
      eyebrow: 'Operating now',
      subtitle: row.note ?? 'Active workspace job',
      pairs: [
        { label: 'Status', value: workingChipLabel(row) },
        { label: 'Started', value: row.since ? formatWhen(row.since, now) : 'Queued' },
      ],
      jobId: cancellableJobIdOf(row) ?? undefined,
    })),
    ...data.conversations.rows.map((conv): ChatDossierEntry => {
      const when = conv.updatedAt ? formatWhen(conv.updatedAt, now) : 'Recent';
      const ch = conv.channel || 'Workspace';
      const citations = conv.citations && conv.citations.length > 0 ? conv.citations : [ch];
      return {
        id: `conv:${conv.id}`,
        kind: 'conv',
        channelGroup: classifyChannel(ch),
        title: clip(conv.title, 80),
        sub: clip(conv.preview, 96),
        badge: ch,
        eyebrow: `${ch} · ${when}`,
        subtitle: conv.title,
        pairs: [
          { label: 'Channel', value: ch },
          { label: 'Updated', value: when },
          { label: 'Citations', value: String(citations.length) },
        ],
        chat: {
          userMessage: conv.userMessage || conv.title,
          userMeta: `You · ${ch} · ${when}`,
          philMessage: conv.philMessage || conv.preview,
          citations,
        },
        convId: conv.id,
      };
    }),
    ...(data.isAdminViewer
      ? data.log.rows.slice(0, 12).map((turn): ChatDossierEntry => {
          const when = formatWhen(turn.createdAt, now);
          const citations = [turn.door, turn.result.label].filter(Boolean);
          return {
            id: `turn:${turn.id}`,
            kind: 'turn',
            channelGroup: classifyChannel(turn.door),
            title: clip(turn.asked, 80),
            sub: turn.reply ? clip(turn.reply, 96) : turn.result.label,
            badge: turn.door,
            eyebrow: `${turn.door} · ${when}`,
            subtitle: `${turn.who} via ${turn.door}`,
            pairs: [
              { label: 'Channel', value: turn.door },
              { label: 'Outcome', value: turn.result.label },
              { label: 'When', value: when },
            ],
            chat: {
              userMessage: turn.question,
              userMeta: `${turn.who} · ${turn.door} · ${when}`,
              philMessage: turn.reply ?? 'No reply recorded for this turn.',
              citations,
            },
          };
        })
      : []),
  ];

  const filtered = entries.filter((e) => lens === 'all' || e.channelGroup === lens);
  const active = filtered.find((e) => e.id === selectedId) ?? filtered[0] ?? null;

  const detailActions: ExpandedAction[] = [];
  if (active?.kind === 'conv' && active.convId) {
    detailActions.push({ id: 'open-conv', label: 'Open in Phil', tone: 'primary' });
  } else if (active?.kind === 'working' && active.jobId && data.jobControl.canCancel) {
    const busy = data.jobControl.cancellingJobId === active.jobId;
    detailActions.push({
      id: 'cancel-job',
      label: busy ? 'Stopping...' : 'Stop job',
      tone: 'outline',
      disabled: busy,
      confirm: {
        prompt: `Stop Phil job "${clip(active.title, 48)}"?`,
        confirmLabel: 'Confirm stop',
      },
    });
  } else if (active) {
    detailActions.push({ id: 'open-phil', label: 'Open Phil chat', tone: 'primary' });
  }

  return {
    headline:
      data.working.length > 0
        ? `${data.working.length} operating`
        : `${data.conversations.rows.length} recent`,
    statusPill: data.jobControl.error ? 'Stop failed' : 'Web & SMS dossier',
    error: data.jobControl.error ?? undefined,
    lens: {
      activeId: lens,
      chips: [
        { id: 'all', label: 'All chats' },
        { id: 'web', label: 'Web' },
        { id: 'sms', label: 'SMS & text' },
        { id: 'working', label: 'Operating' },
      ],
    },
    headerActions: [{ id: 'open-phil', label: 'Open Phil chat', tone: 'primary' }],
    listTitle: 'Conversations & turns',
    items: filtered.map((e) => ({ id: e.id, title: e.title, sub: e.sub, badge: e.badge })),
    selectedId: active?.id ?? null,
    detail: active
      ? {
          eyebrow: active.eyebrow,
          title: active.title,
          subtitle: active.subtitle,
          pairs: active.pairs,
          ...(active.chat ? { chat: active.chat } : {}),
          actions: detailActions,
        }
      : null,
    handlers: {
      onSelectItem: setSelectedId,
      onSelectChip: ({ groupId, chipId }) => {
        if (
          groupId === 'lens' &&
          (chipId === 'all' || chipId === 'web' || chipId === 'sms' || chipId === 'working')
        ) {
          setLens(chipId);
        }
      },
      onAction: async ({ actionId }) => {
        if (actionId === 'open-phil') {
          window.dispatchEvent(new CustomEvent('open-phil', { detail: {} }));
          ctx.collapse();
        } else if (actionId === 'open-conv' && active?.convId) {
          window.dispatchEvent(
            new CustomEvent('open-phil', { detail: { conversationId: active.convId } }),
          );
          ctx.collapse();
        } else if (actionId === 'cancel-job' && active?.jobId) {
          await data.jobControl.cancel(active.jobId);
          ctx.onDataMutated?.(['chats', 'activity']);
        }
      },
    },
    zeroLine: 'No conversations yet. Ask Phil anything from your record.',
  };
}
