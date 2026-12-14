/**
 * Pure stencil face models for the four Phil Action Cards:
 * Connections, Guardrails, role-scoped Activity (organization + shared admin activity
 * for admins; own activity + shared admin governance updates for standard members),
 * and Your chats (one larger 4x2 rectangle with live operating indicators on ongoing chats).
 */
import { Bot, Loader, Smartphone } from 'lucide-react';
import type { ActionsModel, ChecklistModel, FeedModel } from '@features/widgets';
import { workspaceLabelForTab } from '@features/agent-tasks';
import { clip, formatWhen, type DoorTile, type WorkingRow } from './philPageModel';
import type { PhilPageData } from './usePhilPageData';

export interface PhilConversationPreviewRow {
  readonly id: string;
  readonly title: string;
  readonly preview: string;
  readonly updatedAt: string;
  readonly channel: string;
  readonly userMessage?: string;
  readonly philMessage?: string;
  readonly citations?: readonly string[];
}

export interface PhilConversationsRead {
  readonly rows: readonly PhilConversationPreviewRow[];
  readonly loading: boolean;
  readonly error: boolean;
  readonly retry: () => void;
}

function extractCitationLabels(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const labels: string[] = [];
  for (const item of raw) {
    if (typeof item === 'string' && item.trim()) {
      labels.push(item.trim());
    } else if (item && typeof item === 'object') {
      const obj = item as Record<string, unknown>;
      const label =
        (typeof obj.label === 'string' && obj.label.trim()) ||
        (typeof obj.title === 'string' && obj.title.trim()) ||
        (typeof obj.source === 'string' && obj.source.trim()) ||
        (typeof obj.kind === 'string' && obj.kind.trim()) ||
        '';
      if (label) labels.push(label);
    }
  }
  return [...new Set(labels)].slice(0, 6);
}

/** Extracts clean conversation previews from `intelligenceApi.listConversations` rows. */
export function normalizePhilConversations(raw: unknown): PhilConversationPreviewRow[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((entry): PhilConversationPreviewRow[] => {
    if (!entry || typeof entry !== 'object') return [];
    const rec = entry as Record<string, unknown>;
    const id = typeof rec.id === 'string' && rec.id.trim() ? rec.id.trim() : '';
    if (!id) return [];
    const rawTitle =
      (typeof rec.title === 'string' && rec.title.trim()) ||
      (typeof rec.session_title === 'string' && rec.session_title.trim()) ||
      '';
    const updatedAt =
      typeof rec.updated_at === 'string' && rec.updated_at
        ? rec.updated_at
        : typeof rec.updatedAt === 'string' && rec.updatedAt
          ? rec.updatedAt
          : '';
    const msgs = Array.isArray(rec.messages)
      ? (rec.messages as Array<Record<string, unknown>>)
      : [];
    let lastReply = '';
    let firstUser = '';
    let citations: string[] = [];
    for (const msg of msgs) {
      if (!msg || typeof msg !== 'object') continue;
      const content = typeof msg.content === 'string' ? msg.content.trim() : '';
      if (!content) continue;
      if (msg.role === 'user' && !firstUser) firstUser = content;
      if (msg.role === 'assistant') {
        lastReply = content;
        const found = extractCitationLabels(msg.sourceCitations ?? msg.citations);
        if (found.length > 0) citations = found;
      }
    }
    const rawChannel = typeof rec.channel === 'string' ? rec.channel.trim().toLowerCase() : '';
    const channel =
      rawChannel === 'sms'
        ? 'SMS'
        : rawChannel === 'imessage'
          ? 'iMessage'
          : rawChannel === 'whatsapp'
            ? 'WhatsApp'
            : 'Workspace';
    const title = rawTitle || firstUser || 'Conversation with Phil';
    const preview = lastReply || firstUser || 'Open conversation in Phil';
    return [
      {
        id,
        title,
        preview,
        updatedAt,
        channel,
        ...(firstUser ? { userMessage: firstUser } : {}),
        ...(lastReply ? { philMessage: lastReply } : {}),
        ...(citations.length > 0 ? { citations } : {}),
      },
    ];
  });
}

export function connectionsChecklistModel(doors: readonly DoorTile[]): ChecklistModel {
  const activeCount = doors.filter((d) => d.tone === 'on').length;
  return {
    done: activeCount,
    total: doors.length,
    items: doors.map((door) => ({
      id: door.id,
      title: door.id === 'agents' ? 'Outside agents (MCP)' : door.name,
      detail: door.detail,
      state:
        door.tone === 'on'
          ? ('done' as const)
          : door.tone === 'unknown'
            ? ('due' as const)
            : ('todo' as const),
      due: door.status,
    })),
    zeroLine: 'No platforms or external agents connected yet.',
  };
}

export function guardrailsChecklistModel(
  state: PhilPageData['guardrails']['state'],
): ChecklistModel {
  if (!state) {
    return {
      done: 0,
      total: 3,
      items: [],
      zeroLine: 'Guardrails have not loaded yet.',
    };
  }
  if (state.paused) {
    return {
      done: 0,
      total: 3,
      items: [
        {
          id: 'paused',
          title: 'Phil paused across all doors',
          detail: state.pauseReason?.trim() || 'Paused by workspace admin',
          state: 'blocked',
        },
      ],
      zeroLine: 'Phil is paused.',
    };
  }
  const ceilingDollars = Math.round((state.autoMaxAmountCents ?? 0) / 100);
  const autoTitle = state.autoEnabled
    ? `Auto mode up to $${ceilingDollars.toLocaleString('en-US')}`
    : 'Human approval required for writes';
  const sendTitle = state.allowExternalSendAuto
    ? 'External sends allowed inside Auto'
    : 'External sends require human approval';
  return {
    done: 3,
    total: 3,
    items: [
      { id: 'ceiling', title: autoTitle, state: 'done' },
      { id: 'external', title: sendTitle, state: 'done' },
      { id: 'web-verify', title: 'Authenticated web verification active', state: 'done' },
    ],
    zeroLine: 'Guardrails active.',
  };
}

/** Shared admin governance notices visible to both admins and standard workspace members. */
export function buildSharedAdminGovernanceRows(
  data: Pick<PhilPageData, 'guardrails' | 'doors'>,
  now: Date,
): Array<{ id: string; title: string; detail: string; at: string; when: string }> {
  const out: Array<{ id: string; title: string; detail: string; at: string; when: string }> = [];
  const g = data.guardrails.state;
  const fallbackIso = g?.updatedAt ?? now.toISOString();
  const when = g?.updatedAt ? formatWhen(g.updatedAt, now) : 'Active';

  if (g?.paused) {
    out.push({
      id: 'shared-admin-paused',
      title: g.pauseReason?.trim()
        ? `Admin paused Phil: ${g.pauseReason.trim()}`
        : 'Admin paused Phil across all connections',
      detail: 'Shared admin update · Visible to all members',
      at: g.pausedAt ?? fallbackIso,
      when: g.pausedAt ? formatWhen(g.pausedAt, now) : when,
    });
  } else if (g) {
    out.push({
      id: 'shared-admin-guardrail',
      title: g.autoEnabled
        ? 'Admin guardrail: Auto enabled within workspace ceiling'
        : 'Admin guardrail: Named human approval required before writes',
      detail: 'Shared admin update · Guardrails',
      at: fallbackIso,
      when,
    });
  }

  const agentsDoor = data.doors.find((d) => d.id === 'agents');
  if (agentsDoor?.tone === 'on') {
    out.push({
      id: 'shared-admin-agents',
      title: 'Admin connection: Outside MCP agents enabled (staged writes only)',
      detail: agentsDoor.detail,
      at: fallbackIso,
      when,
    });
  }
  return out;
}

export function activityFeedModel(data: PhilPageData, now: Date): FeedModel {
  const sharedAdmin = buildSharedAdminGovernanceRows(data, now);

  if (data.isAdminViewer) {
    const waitingEntries = data.waiting.map((item) => ({
      id: `wait:${item.id}`,
      title: `Approval waiting: ${item.title}`,
      detail: `${item.proposer ? `Proposed by ${item.proposer.keyName ?? 'outside agent'}` : 'Drafted by Phil'} · ${workspaceLabelForTab(item.workspaceTabId)}`,
      at: item.updatedAt || item.createdAt,
      when: formatWhen(item.updatedAt || item.createdAt, now),
    }));
    const turnEntries = data.log.rows.map((row) => ({
      id: `turn:${row.id}`,
      title: `${row.who}: ${row.asked}`,
      detail: `${row.door} · ${row.result.label}`,
      at: row.createdAt,
      when: formatWhen(row.createdAt, now),
    }));
    return {
      entries: [...waitingEntries, ...turnEntries, ...sharedAdmin],
      span: 'recent',
      zeroLine: 'No organization activity recorded yet.',
    };
  }

  // Non-admin member: strictly own conversations/runs + shared admin governance updates.
  const ownChatEntries = data.conversations.rows.map((conv) => ({
    id: `own:${conv.id}`,
    title: `You: ${clip(conv.title, 72)}`,
    detail: clip(conv.preview, 84),
    at: conv.updatedAt || now.toISOString(),
    when: conv.updatedAt ? formatWhen(conv.updatedAt, now) : 'Recent',
  }));
  return {
    entries: [...ownChatEntries, ...sharedAdmin],
    span: 'for you',
    zeroLine: 'No activity for your account yet.',
  };
}

export function workingChipLabel(row: WorkingRow): string {
  if (row.queued) return 'Operating · Queued';
  if (row.progress) return `Operating · ${row.progress.done} of ${row.progress.total}`;
  return 'Operating now';
}

export function yourChatsActionsModel(data: PhilPageData, now: Date): ActionsModel {
  const operatingItems = data.working.map((row) => ({
    id: `working:${row.id}`,
    title: row.title,
    detail: row.note ?? 'Phil is actively operating on this task',
    icon: Loader,
    status: { label: workingChipLabel(row), tone: 'warn' as const },
  }));

  const convItems =
    data.conversations.rows.length > 0
      ? data.conversations.rows.map((conv) => ({
          id: `conv:${conv.id}`,
          title: clip(conv.title, 80),
          detail: clip(conv.preview, 96),
          icon: conv.channel === 'iMessage' || conv.channel === 'SMS' ? Smartphone : Bot,
          status: {
            label: conv.updatedAt
              ? `${formatWhen(conv.updatedAt, now)} · ${conv.channel}`
              : conv.channel,
            tone: 'quiet' as const,
          },
        }))
      : data.isAdminViewer
        ? data.log.rows.map((turn) => ({
            id: `turn:${turn.id}`,
            title: turn.asked,
            detail: turn.reply ? clip(turn.reply, 96) : turn.result.label,
            icon: turn.door === 'iMessage' || turn.door === 'SMS' ? Smartphone : Bot,
            status: {
              label: `${formatWhen(turn.createdAt, now)} · ${turn.door}`,
              tone: 'quiet' as const,
            },
          }))
        : [];

  const allItems = [...operatingItems, ...convItems];
  const operatingCount = operatingItems.length;
  const recentCount = convItems.length;

  const total = operatingCount > 0 ? operatingCount : recentCount;
  const unit =
    operatingCount > 0
      ? `${operatingCount === 1 ? 'chat operating now' : 'chats operating now'}${recentCount > 0 ? ` · ${recentCount} recent` : ''}`
      : recentCount === 1
        ? 'recent chat · 0 operating'
        : 'recent chats · 0 operating';

  return {
    total,
    unit,
    items: allItems,
    zeroLine: 'No conversations yet. Ask Phil anything from your record.',
    action: { label: 'Open chats and live operations' },
  };
}
