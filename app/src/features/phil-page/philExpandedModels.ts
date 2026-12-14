/**
 * Expanded stencil models for Phil Action Cards:
 * Connections (`media-gallery`), Guardrails (`creator-studio`), and Activity (`graph-explorer`).
 */
import { useState } from 'react';
import type {
  CreatorStudioModel,
  ExpandedAction,
  ExpandedStencilContext,
  GraphExplorerModel,
  MediaGalleryModel,
} from '@features/widgets';
import { reviewTabForRecord } from './PhilPageCards';
import { buildSharedAdminGovernanceRows } from './philActionCardFaces';
import { usePhilCardsRuntime } from './philCardsRuntime';

const CEILING_OPTIONS = [
  { id: '0', label: '$0', cents: 0 },
  { id: '250', label: '$250', cents: 25_000 },
  { id: '1000', label: '$1,000', cents: 100_000 },
  { id: '2500', label: '$2,500', cents: 250_000 },
  { id: '5000', label: '$5,000', cents: 500_000 },
] as const;

function nearestCeilingId(cents: number): string {
  const dollars = Math.round(cents / 100);
  let best: (typeof CEILING_OPTIONS)[number] = CEILING_OPTIONS[0];
  let bestDiff = Math.abs(dollars - 0);
  for (const opt of CEILING_OPTIONS) {
    const diff = Math.abs(dollars - opt.cents / 100);
    if (diff < bestDiff) {
      best = opt;
      bestDiff = diff;
    }
  }
  return best.id;
}

export function useConnectionsExpandedModel(ctx: ExpandedStencilContext): MediaGalleryModel {
  const { data } = usePhilCardsRuntime();
  const [lens, setLens] = useState<'all' | 'on' | 'off'>('all');

  const activeCount = data.doors.filter((d) => d.tone === 'on').length;
  const filtered = data.doors.filter((door) => {
    if (lens === 'on') return door.tone === 'on';
    if (lens === 'off') return door.tone !== 'on';
    return true;
  });

  const isSummary = ctx.visibility === 'summary';
  const items: MediaGalleryModel['items'] = filtered.map((door) => ({
    id: door.id,
    eyebrow: door.tone === 'on' ? 'Connected' : door.tone === 'unknown' ? 'Checking' : 'Off',
    title: door.id === 'agents' ? 'Outside agents (MCP)' : door.name,
    meta: isSummary ? door.status : door.detail,
    metric: door.status,
    action:
      door.id === 'agents' && data.isAdminViewer
        ? { id: 'manage-keys', label: 'Manage keys', tone: 'outline' }
        : { id: 'connect', label: door.tone === 'on' ? 'Configure' : 'Connect', tone: 'outline' },
  }));

  const headerActions: ExpandedAction[] = [
    { id: 'connect', label: 'Connect platform', tone: 'primary' },
  ];
  if (data.isAdminViewer) {
    headerActions.push({ id: 'manage-keys', label: 'Manage agent keys', tone: 'outline' });
  }

  return {
    headline: `${activeCount} of ${data.doors.length} active`,
    statusPill: data.textOnPlan ? 'SMS on plan' : 'Workspace doors',
    lens: {
      activeId: lens,
      chips: [
        { id: 'all', label: 'All doors' },
        { id: 'on', label: 'Connected' },
        { id: 'off', label: 'Not connected' },
      ],
    },
    headerActions,
    items,
    handlers: {
      onSelectChip: ({ groupId, chipId }) => {
        if (groupId === 'lens' && (chipId === 'all' || chipId === 'on' || chipId === 'off')) {
          setLens(chipId);
        }
      },
      onAction: ({ actionId }) => {
        if (actionId === 'connect') {
          window.dispatchEvent(
            new CustomEvent('ml-open-connect-tools-modal', {
              detail: { source: 'phil-connections-card' },
            }),
          );
        } else if (actionId === 'manage-keys' && data.isAdminViewer) {
          data.openTab('settings:integrations');
          ctx.collapse();
        }
      },
    },
    zeroLine: 'No platforms or external agents connected yet.',
  };
}

export function useGuardrailsExpandedModel(ctx: ExpandedStencilContext): CreatorStudioModel {
  const { data } = usePhilCardsRuntime();
  const { guardrails } = data;
  const state = guardrails.state;

  const [modeDraft, setModeDraft] = useState<'approval' | 'auto' | null>(null);
  const [ceilingDraft, setCeilingDraft] = useState<string | null>(null);
  const [externalDraft, setExternalDraft] = useState<'human' | 'auto' | null>(null);

  if (guardrails.loading) {
    return {
      loading: true,
      fields: [],
      preview: {
        tag: 'Guardrails',
        title: 'Loading guardrails',
        subtitle: 'Checking organization pause and autonomy rules.',
        facts: [],
      },
      actions: [],
      zeroLine: 'Guardrails have not loaded yet.',
    };
  }
  if (guardrails.error || !state) {
    return {
      error: guardrails.saveError ?? 'Could not load Phil guardrails right now.',
      fields: [],
      preview: {
        tag: 'Guardrails',
        title: 'Guardrails unavailable',
        subtitle: 'Retry to read current autonomy rules.',
        facts: [],
      },
      actions: [],
      zeroLine: 'Guardrails have not loaded yet.',
    };
  }

  const effectiveMode = modeDraft ?? (state.autoEnabled ? 'auto' : 'approval');
  const effectiveCeilingId = ceilingDraft ?? nearestCeilingId(state.autoMaxAmountCents ?? 0);
  const effectiveExternal = externalDraft ?? (state.allowExternalSendAuto ? 'auto' : 'human');
  const ceilingOpt =
    CEILING_OPTIONS.find((opt) => opt.id === effectiveCeilingId) ?? CEILING_OPTIONS[0];
  const isSummary = ctx.visibility === 'summary';
  const canMutate = guardrails.canEdit && !ctx.readOnlyActor && !isSummary;

  const actions: ExpandedAction[] = [];
  if (canMutate) {
    actions.push({
      id: 'toggle-pause',
      label: state.paused ? 'Resume Phil' : 'Pause Phil',
      tone: state.paused ? 'primary' : 'outline',
      disabled: guardrails.saving,
      confirm: {
        prompt: state.paused
          ? 'Resume Phil across all workspace doors?'
          : 'Pause Phil across all workspace doors until resumed?',
        confirmLabel: state.paused ? 'Confirm resume' : 'Confirm pause',
      },
    });
    actions.push({
      id: 'save-guardrails',
      label: guardrails.saving ? 'Saving...' : 'Save guardrails',
      tone: 'primary',
      disabled: guardrails.saving,
      confirm: {
        prompt: `Apply ${effectiveMode === 'auto' ? `Auto up to ${ceilingOpt.label}` : 'Human approval required'} for Phil?`,
        confirmLabel: 'Confirm guardrails',
      },
    });
  }

  return {
    headline: state.paused
      ? 'Paused'
      : state.autoEnabled
        ? `Auto <= ${ceilingOpt.label}`
        : 'Approval only',
    statusPill: state.paused ? 'Phil paused' : guardrails.canEdit ? 'Admin controls' : 'Read-only',
    error: guardrails.saveError ?? undefined,
    fields: [
      {
        id: 'mode',
        label: 'Write approval mode',
        activeId: effectiveMode,
        options: [
          { id: 'approval', label: 'Human approval' },
          { id: 'auto', label: 'Auto within limit' },
        ],
      },
      {
        id: 'ceiling',
        label: 'Autonomy ceiling',
        activeId: effectiveCeilingId,
        options: CEILING_OPTIONS.map((opt) => ({ id: opt.id, label: opt.label })),
      },
      {
        id: 'external',
        label: 'External sends',
        activeId: effectiveExternal,
        options: [
          { id: 'human', label: 'Approve sends' },
          { id: 'auto', label: 'Auto sends' },
        ],
      },
    ],
    preview: {
      tag: state.paused ? 'Paused across all doors' : 'Active guardrails',
      title: state.paused
        ? 'Phil is paused'
        : effectiveMode === 'auto'
          ? `Auto mode up to ${ceilingOpt.label}`
          : 'Human approval required for writes',
      subtitle:
        state.paused && !isSummary && state.pauseReason?.trim()
          ? state.pauseReason.trim()
          : 'Authenticated web verification is active on every governed action.',
      facts: [
        { label: 'Posture', value: state.paused ? 'Paused' : 'Operating' },
        {
          label: 'Write ceiling',
          value: effectiveMode === 'auto' ? ceilingOpt.label : '$0 (approval)',
        },
        {
          label: 'External sends',
          value: effectiveExternal === 'auto' ? 'Allowed in Auto' : 'Human approval required',
        },
        { label: 'Web verification', value: 'Active' },
      ],
    },
    actions,
    handlers: {
      onSelectChip: ({ groupId, chipId }) => {
        if (!canMutate) return;
        if (groupId === 'mode' && (chipId === 'approval' || chipId === 'auto')) {
          setModeDraft(chipId);
        } else if (groupId === 'ceiling') {
          setCeilingDraft(chipId);
        } else if (groupId === 'external' && (chipId === 'human' || chipId === 'auto')) {
          setExternalDraft(chipId);
        }
      },
      onAction: async ({ actionId }) => {
        if (!canMutate) return;
        if (actionId === 'toggle-pause') {
          await guardrails.save({ paused: !state.paused, pauseReason: null });
          ctx.onDataMutated?.(['guardrails', 'activity']);
        } else if (actionId === 'save-guardrails') {
          const ok = await guardrails.save({
            autoEnabled: effectiveMode === 'auto',
            autoMaxAmountCents: ceilingOpt.cents,
            allowExternalSendAuto: effectiveExternal === 'auto',
          });
          if (ok) {
            setModeDraft(null);
            setCeilingDraft(null);
            setExternalDraft(null);
            ctx.onDataMutated?.(['guardrails', 'activity']);
          }
        }
      },
    },
    zeroLine: 'Guardrails have not loaded yet.',
  };
}

export function useActivityExpandedModel(ctx: ExpandedStencilContext): GraphExplorerModel {
  const { data, now } = usePhilCardsRuntime();
  const [lens, setLens] = useState<'all' | 'governance'>('all');

  if (data.ledger.kind === 'loading' || (data.isAdminViewer && data.log.loading)) {
    return {
      loading: true,
      graph: null,
      callout: { eyebrow: 'Activity', value: '0', note: 'Loading Phil activity.' },
      metrics: [],
      zeroLine: data.isAdminViewer
        ? 'No organization activity recorded yet.'
        : 'No activity for your account yet.',
    };
  }
  if (data.ledger.kind === 'error') {
    return {
      error: 'Could not load Phil activity right now.',
      graph: null,
      callout: { eyebrow: 'Activity', value: '0', note: 'Could not load activity.' },
      metrics: [],
      zeroLine: 'No activity recorded yet.',
    };
  }

  const sharedAdmin = buildSharedAdminGovernanceRows(data, now);
  const byDoor = new Map<string, { answered: number; waiting: number }>();

  if (data.isAdminViewer) {
    if (lens === 'all') {
      for (const row of data.log.rows) {
        const door = row.door || 'Workspace';
        const prev = byDoor.get(door) ?? { answered: 0, waiting: 0 };
        const isDone = row.result.tone === 'done';
        byDoor.set(door, {
          answered: prev.answered + (isDone ? 1 : 0),
          waiting: prev.waiting + (isDone ? 0 : 1),
        });
      }
    }
    if (data.waiting.length > 0) {
      const prev = byDoor.get('Approvals') ?? { answered: 0, waiting: 0 };
      byDoor.set('Approvals', {
        answered: prev.answered,
        waiting: prev.waiting + data.waiting.length,
      });
    }
  } else if (lens === 'all') {
    for (const conv of data.conversations.rows) {
      const door = conv.channel || 'Workspace';
      const prev = byDoor.get(door) ?? { answered: 0, waiting: 0 };
      byDoor.set(door, { answered: prev.answered + 1, waiting: prev.waiting });
    }
  }

  if (sharedAdmin.length > 0 && (lens === 'governance' || byDoor.size === 0)) {
    byDoor.set('Governance', { answered: sharedAdmin.length, waiting: 0 });
  }

  const entries = [...byDoor.entries()].slice(0, 6);
  const totalCount = data.isAdminViewer
    ? data.log.rows.length + data.waiting.length + sharedAdmin.length
    : data.conversations.rows.length + sharedAdmin.length;
  const firstWaiting = data.waiting[0] ?? null;

  return {
    headline: `${totalCount} ${totalCount === 1 ? 'event' : 'events'}`,
    statusPill: data.isAdminViewer ? 'Org & admin scope' : 'Your account & admin updates',
    lens: {
      activeId: lens,
      chips: [
        { id: 'all', label: data.isAdminViewer ? 'All org activity' : 'Your activity' },
        { id: 'governance', label: 'Governance & approvals' },
      ],
    },
    headerActions:
      data.isAdminViewer && firstWaiting
        ? [{ id: 'review-waiting', label: 'Review waiting', tone: 'primary' }]
        : undefined,
    graph:
      entries.length > 0
        ? {
            kind: 'bars',
            data: {
              cols: entries.map(([, b]) => [b.answered, b.waiting]),
              slots: Math.max(entries.length, 3),
              ax: entries.map(([door]) => door),
              channels: ['Completed', 'Needs review'],
            },
            channels: ['Completed', 'Needs review'],
          }
        : null,
    callout: {
      eyebrow: data.isAdminViewer ? 'Organization turns' : 'Personal activity',
      value: String(totalCount),
      note:
        data.waiting.length > 0 && data.isAdminViewer
          ? `${data.waiting.length} waiting for named human approval.`
          : (sharedAdmin[0]?.title ?? 'Scoped to recorded Phil turns and governance updates.'),
    },
    metrics: [
      {
        label: data.isAdminViewer ? 'Org turns' : 'Your chats',
        value: String(data.isAdminViewer ? data.log.rows.length : data.conversations.rows.length),
      },
      { label: 'Waiting approval', value: String(data.isAdminViewer ? data.waiting.length : 0) },
      { label: 'Admin updates', value: String(sharedAdmin.length) },
    ],
    handlers: {
      onSelectChip: ({ groupId, chipId }) => {
        if (groupId === 'lens' && (chipId === 'all' || chipId === 'governance')) {
          setLens(chipId);
        }
      },
      onAction: ({ actionId }) => {
        if (actionId === 'review-waiting' && firstWaiting) {
          data.openTab(reviewTabForRecord(firstWaiting));
          ctx.collapse();
        }
      },
    },
    zeroLine: data.isAdminViewer
      ? 'No organization activity recorded yet.'
      : 'No activity for your account yet.',
  };
}
