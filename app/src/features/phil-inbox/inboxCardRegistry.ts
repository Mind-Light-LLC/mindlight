import { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCircle2, SlidersHorizontal } from 'lucide-react';
import type { PhilNotifyPrefs } from '@api';
import {
  cardRegistry,
  cardSize,
  defineCard,
  type CardModule,
  type CardRegistry,
  type CardState,
  type ExpandedActionEvent,
  type ExpandedChipEvent,
  type ExpandedStencilContext,
  type LayoutSeed,
  type StencilView,
} from '@features/widgets';
import { useInboxCardContext } from './inboxCardContext';
import {
  buildApprovalsClosedModel,
  buildApprovalsExpandedModel,
  buildUnreadClosedModel,
  buildUnreadExpandedModel,
  type ApprovalsLensId,
  type UnreadLensId,
} from './inboxCardModels';
import {
  QUIET_PRESETS,
  buildDeliveryClosedModel,
  buildDeliveryExpandedModel,
} from './inboxDeliveryModels';

const CELL_1X1 = cardSize(1, 1);
const CELL_2X1 = cardSize(2, 1);
const CELL_2X2 = cardSize(2, 2);

const INBOX_SIZE = {
  min: CELL_1X1,
  max: CELL_2X2,
  presets: [CELL_2X1, CELL_2X2],
  defaultSize: CELL_2X1,
};

function useInboxNoticesState(): CardState {
  const { inbox } = useInboxCardContext();
  if (inbox.loading) return { status: 'loading' };
  if (inbox.error) return { status: 'error', retry: () => inbox.retry?.() };
  return { status: 'ready' };
}

function useInboxPrefsState(): CardState {
  const { prefsState } = useInboxCardContext();
  if (prefsState.loading) return { status: 'loading' };
  if (prefsState.loadError) return { status: 'error', retry: () => prefsState.retry?.() };
  return { status: 'ready' };
}

function useNoticeActionHandler(ctx: ExpandedStencilContext) {
  const { inbox, onOpenNotice } = useInboxCardContext();
  return useCallback(
    async (event: ExpandedActionEvent) => {
      if (event.actionId === 'retry-inbox') {
        inbox.retry?.();
        return;
      }
      if (event.actionId === 'open-delivery') {
        ctx.open('delivery');
        return;
      }
      if (event.actionId === 'open-unread') {
        ctx.open('unread');
        return;
      }
      if (event.actionId === 'open-approvals') {
        ctx.open('approvals');
        return;
      }
      if (event.actionId === 'mark-all-read') {
        await inbox.markAllRead();
        ctx.onDataMutated?.(['unread', 'approvals']);
        return;
      }
      if (!event.itemId) return;
      if (event.actionId === 'mark-read') {
        await inbox.setRead(event.itemId, true);
        ctx.onDataMutated?.(['unread', 'approvals']);
        return;
      }
      if (event.actionId === 'mark-unread') {
        await inbox.setRead(event.itemId, false);
        ctx.onDataMutated?.(['unread', 'approvals']);
        return;
      }
      if (event.actionId === 'open' && onOpenNotice) {
        const target = inbox.notices.find((n) => n.id === event.itemId);
        if (target) onOpenNotice(target);
      }
    },
    [ctx, inbox, onOpenNotice],
  );
}

function useUnreadExpanded(ctx: ExpandedStencilContext) {
  const { inbox, prefsState, onOpenNotice, now } = useInboxCardContext();
  const [lens, setLens] = useState<UnreadLensId>('unread');
  const onAction = useNoticeActionHandler(ctx);
  const onSelectChip = useCallback((event: ExpandedChipEvent) => {
    if (event.groupId === 'lens') {
      if (event.chipId === 'unread' || event.chipId === 'all' || event.chipId === 'urgent') {
        setLens(event.chipId);
      }
    }
  }, []);

  const model = buildUnreadExpandedModel({
    notices: inbox.notices,
    unread: inbox.unread,
    prefs: prefsState.prefs,
    lens,
    visibility: ctx.visibility,
    loading: inbox.loading,
    error: inbox.error,
    canOpen: Boolean(onOpenNotice),
    at: now(),
  });
  return { ...model, handlers: { onAction, onSelectChip } };
}

function useApprovalsExpanded(ctx: ExpandedStencilContext) {
  const { inbox, onOpenNotice, now } = useInboxCardContext();
  const [lens, setLens] = useState<ApprovalsLensId>('open');
  const onAction = useNoticeActionHandler(ctx);
  const onSelectChip = useCallback((event: ExpandedChipEvent) => {
    if (event.groupId === 'lens') {
      if (event.chipId === 'open' || event.chipId === 'urgent' || event.chipId === 'all') {
        setLens(event.chipId);
      }
    }
  }, []);

  const model = buildApprovalsExpandedModel({
    notices: inbox.notices,
    lens,
    visibility: ctx.visibility,
    loading: inbox.loading,
    error: inbox.error,
    canOpen: Boolean(onOpenNotice),
    at: now(),
  });
  return { ...model, handlers: { onAction, onSelectChip } };
}

function prefsEqual(a: PhilNotifyPrefs | null, b: PhilNotifyPrefs | null): boolean {
  if (!a || !b) return a === b;
  return (
    a.inboxEnabled === b.inboxEnabled &&
    a.smsEnabled === b.smsEnabled &&
    a.emailEnabled === b.emailEnabled &&
    a.quietStartMinute === b.quietStartMinute &&
    a.quietEndMinute === b.quietEndMinute &&
    a.timezone === b.timezone &&
    a.dailyCap === b.dailyCap
  );
}

function applyDeliveryChip(current: PhilNotifyPrefs, event: ExpandedChipEvent): PhilNotifyPrefs {
  if (event.groupId === 'quiet') {
    const preset = QUIET_PRESETS.find((p) => p.id === event.chipId);
    if (!preset) return current;
    return { ...current, quietStartMinute: preset.start, quietEndMinute: preset.end };
  }
  if (event.groupId === 'cap') {
    const cap = Number(event.chipId);
    if (!Number.isInteger(cap)) return current;
    return { ...current, dailyCap: cap };
  }
  if (event.groupId === 'channels') {
    if (event.chipId === 'in-app') return { ...current, smsEnabled: false, emailEnabled: false };
    if (event.chipId === 'email') return { ...current, smsEnabled: false, emailEnabled: true };
    if (event.chipId === 'sms') return { ...current, smsEnabled: true, emailEnabled: false };
    if (event.chipId === 'all') return { ...current, smsEnabled: true, emailEnabled: true };
  }
  if (event.groupId === 'timezone') {
    return { ...current, timezone: event.chipId };
  }
  return current;
}

function useDeliveryExpanded(ctx: ExpandedStencilContext) {
  const { prefsState } = useInboxCardContext();
  const [draft, setDraft] = useState<PhilNotifyPrefs | null>(prefsState.prefs);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setDraft(prefsState.prefs);
  }, [prefsState.prefs]);

  const dirty = !prefsEqual(draft, prefsState.prefs);

  const onSelectChip = useCallback((event: ExpandedChipEvent) => {
    setSaved(false);
    setDraft((prev) => (prev ? applyDeliveryChip(prev, event) : prev));
  }, []);

  const onAction = useCallback(
    async (event: ExpandedActionEvent) => {
      if (event.actionId === 'retry-prefs') {
        prefsState.retry?.();
        return;
      }
      if (event.actionId === 'open-unread') {
        ctx.open('unread');
        return;
      }
      if (event.actionId === 'reset') {
        setSaved(false);
        setDraft(prefsState.prefs);
        return;
      }
      if (event.actionId === 'save' && draft) {
        const ok = await prefsState.save(draft);
        if (ok) {
          setSaved(true);
          ctx.onDataMutated?.(['delivery', 'unread']);
        }
      }
    },
    [ctx, draft, prefsState],
  );

  const model = buildDeliveryExpandedModel({
    draft,
    dirty,
    saved,
    saving: prefsState.saving,
    loading: prefsState.loading,
    loadError: prefsState.loadError,
    saveError: prefsState.saveError,
    visibility: ctx.visibility,
  });
  return { ...model, handlers: { onAction, onSelectChip } };
}

const inboxCard = (spec: Parameters<typeof defineCard>[0]) => defineCard(spec);

export const UNREAD_INBOX_CARD: CardModule = {
  card: inboxCard({
    key: 'unread',
    title: 'Unread notices',
    page: 'home',
    group: 'programs',
    hasSummaryFace: true,
    size: INBOX_SIZE,
    purpose: {
      jobId: 'RC-05',
      why: 'Shows unread notices from Phil background work so staff can open or mark them read.',
    },
  }),
  icon: Bell,
  popup: {
    size: 'wide',
    sentence: 'What Phil finished or flagged in the background.',
    source: 'From your workspace Phil notifications.',
  },
  useCardState: useInboxNoticesState,
  stencil: {
    kind: 'actions',
    useModel: (view: StencilView) => {
      const { inbox, now } = useInboxCardContext();
      return buildUnreadClosedModel(inbox.notices, inbox.unread, view.visibility, now());
    },
  },
  expanded: {
    kind: 'action-queue',
    shape: 'ledger',
    useModel: useUnreadExpanded,
  },
};

export const APPROVALS_INBOX_CARD: CardModule = {
  card: inboxCard({
    key: 'approvals',
    title: 'Needs your decision',
    page: 'home',
    group: 'programs',
    hasSummaryFace: true,
    size: INBOX_SIZE,
    purpose: {
      jobId: 'RC-05',
      why: 'Surfaces urgent and action-required Phil notices waiting on human review.',
    },
  }),
  icon: CheckCircle2,
  popup: {
    size: 'lg',
    sentence: 'Items Phil flagged for your review or sign-off.',
    source: 'From action and urgent Phil notifications.',
  },
  useCardState: useInboxNoticesState,
  stencil: {
    kind: 'actions',
    useModel: (view: StencilView) => {
      const { inbox, now } = useInboxCardContext();
      return buildApprovalsClosedModel(inbox.notices, view.visibility, now());
    },
  },
  expanded: {
    kind: 'action-queue',
    shape: 'compact',
    useModel: useApprovalsExpanded,
  },
};

export const DELIVERY_INBOX_CARD: CardModule = {
  card: inboxCard({
    key: 'delivery',
    title: 'Delivery and quiet hours',
    page: 'home',
    group: 'programs',
    hasSummaryFace: true,
    size: INBOX_SIZE,
    purpose: {
      jobId: 'RC-05',
      why: 'Configures quiet hours, daily delivery cap, and notification channels.',
    },
  }),
  icon: SlidersHorizontal,
  popup: {
    size: 'wide',
    sentence: 'Control quiet hours, daily caps, and SMS or email delivery.',
    source: 'From your workspace notification preferences.',
  },
  useCardState: useInboxPrefsState,
  stencil: {
    kind: 'checklist',
    useModel: (view: StencilView) => {
      const { prefsState } = useInboxCardContext();
      return buildDeliveryClosedModel(prefsState.prefs, view.visibility);
    },
  },
  expanded: {
    kind: 'creator-studio',
    shape: 'wide',
    useModel: useDeliveryExpanded,
  },
};

export const INBOX_CARD_MODULES: readonly CardModule[] = [
  UNREAD_INBOX_CARD,
  APPROVALS_INBOX_CARD,
  DELIVERY_INBOX_CARD,
];

export const INBOX_SEEDS: readonly LayoutSeed[] = INBOX_CARD_MODULES.map((m) => m.card.key);

export const inboxCardRegistry: CardRegistry = cardRegistry('home', INBOX_CARD_MODULES);
