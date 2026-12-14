/**
 * Production Action Card modules for `PhilPage`:
 * 1. Connections (`connections`, 1x1): platforms, messaging channels, and external MCP agents
 * 2. Guardrails (`guardrails`, 1x1): Pause Phil, autonomy ceilings, and web verification rules
 * 3. Activity / Your activity (`activity`, 2x1): full org + shared admin governance for admins;
 *    strictly own activity + shared admin governance updates for non-admin members
 * 4. Your chats (`chats`, 4x2 larger rectangle): cited Web and SMS dossier with live Operating indicators
 */
import { Activity, MessageSquare, PlugZap, ShieldCheck } from 'lucide-react';
import {
  cardRegistry,
  cardSize,
  defineCard,
  type CardModule,
  type CardRegistry,
  type CardSpec,
  type CardState,
  type LayoutSeed,
} from '@features/widgets';
import {
  activityFeedModel,
  connectionsChecklistModel,
  guardrailsChecklistModel,
  yourChatsActionsModel,
} from './philActionCardFaces';
import { PhilCardsDataProvider, usePhilCardsRuntime } from './philCardsRuntime';
import { useChatsExpandedModel } from './philChatsExpandedModel';
import {
  useActivityExpandedModel,
  useConnectionsExpandedModel,
  useGuardrailsExpandedModel,
} from './philExpandedModels';
import type { PhilPageData } from './usePhilPageData';

export { PhilCardsDataProvider, usePhilCardsRuntime };

const one = cardSize(1, 1);
const wide = cardSize(2, 1);
const largeRect = cardSize(4, 2);

function ledgerCardState(data: PhilPageData): CardState {
  if (data.ledger.kind === 'loading') return { status: 'loading' };
  if (data.ledger.kind === 'error') return { status: 'error', retry: data.retryLedger };
  return { status: 'ready' };
}

const philCard = (spec: CardSpec) => defineCard(spec);

export function buildPhilCardModules(isAdminViewer: boolean): readonly CardModule[] {
  const connectionsCard: CardModule = {
    card: philCard({
      key: 'connections',
      title: 'Connections',
      page: 'home',
      group: 'programs',
      size: { min: one, max: one },
      purpose: {
        jobId: 'RC-05',
        why: 'Shows connected platforms, messaging doors, and external MCP agents reaching Phil.',
      },
    }),
    icon: PlugZap,
    popup: {
      size: 'lg',
      sentence: 'Platforms, messaging channels, and external agents connected to Phil.',
      source: 'From workspace doors and MCP agent settings.',
    },
    useCardState: () => ({ status: 'ready' }),
    stencil: {
      kind: 'checklist',
      useModel: () => connectionsChecklistModel(usePhilCardsRuntime().data.doors),
    },
    expanded: {
      kind: 'media-gallery',
      shape: 'wide',
      useModel: useConnectionsExpandedModel,
    },
  };

  const guardrailsCard: CardModule = {
    card: philCard({
      key: 'guardrails',
      title: 'Guardrails',
      page: 'home',
      group: 'programs',
      size: { min: one, max: one },
      purpose: {
        jobId: 'BD-01',
        why: 'Displays and governs Phil pause controls, approval ceilings, and external send rules.',
      },
    }),
    icon: ShieldCheck,
    popup: {
      size: 'lg',
      sentence: 'Pause Phil, autonomy ceilings, and human verification rules.',
      source: 'From organization guardrails.',
    },
    useCardState: () => {
      const { guardrails } = usePhilCardsRuntime().data;
      if (guardrails.loading) return { status: 'loading' };
      if (guardrails.error) return { status: 'error', retry: guardrails.retry };
      return { status: 'ready' };
    },
    stencil: {
      kind: 'checklist',
      useModel: () => guardrailsChecklistModel(usePhilCardsRuntime().data.guardrails.state),
    },
    expanded: {
      kind: 'creator-studio',
      shape: 'wide',
      useModel: useGuardrailsExpandedModel,
    },
  };

  const activityCard: CardModule = {
    card: philCard({
      key: 'activity',
      title: isAdminViewer ? 'Activity' : 'Your activity',
      page: 'home',
      group: 'programs',
      size: { min: wide, max: wide },
      purpose: {
        jobId: 'RC-05',
        why: 'Shows organization and admin activity to admins, and scopes members to own activity plus shared admin updates.',
      },
    }),
    icon: Activity,
    popup: {
      size: 'lg',
      sentence: isAdminViewer
        ? 'Organization turns, pending approvals, and shared admin governance updates.'
        : 'Your own Phil activity plus admin governance updates shared with the workspace.',
      source: isAdminViewer
        ? 'From organization turn and approval logs.'
        : 'Scoped to your account and shared admin updates.',
    },
    useCardState: () => ledgerCardState(usePhilCardsRuntime().data),
    stencil: {
      kind: 'feed',
      useModel: () => {
        const { data, now } = usePhilCardsRuntime();
        return activityFeedModel(data, now);
      },
    },
    expanded: {
      kind: 'graph-explorer',
      shape: 'wide',
      useModel: useActivityExpandedModel,
    },
  };

  const chatsCard: CardModule = {
    card: philCard({
      key: 'chats',
      title: 'Your chats',
      page: 'home',
      group: 'programs',
      size: { min: largeRect, max: largeRect },
      purpose: {
        jobId: 'RC-05',
        why: 'Displays your Phil conversations in one larger rectangle with previews and live operating indicators.',
      },
    }),
    icon: MessageSquare,
    popup: {
      size: 'lg',
      sentence:
        'Your conversations with previews and live step progress on ongoing Phil operations.',
      source: 'Scoped to your conversations and active workspace jobs.',
    },
    useCardState: () => ledgerCardState(usePhilCardsRuntime().data),
    stencil: {
      kind: 'actions',
      useModel: () => {
        const { data, now } = usePhilCardsRuntime();
        return yourChatsActionsModel(data, now);
      },
    },
    expanded: {
      kind: 'dossier-split',
      shape: 'wide',
      useModel: useChatsExpandedModel,
    },
  };

  return [connectionsCard, guardrailsCard, activityCard, chatsCard];
}

export function buildPhilCardRegistry(isAdminViewer: boolean): {
  readonly registry: CardRegistry;
  readonly seeds: readonly LayoutSeed[];
} {
  const modules = buildPhilCardModules(isAdminViewer);
  return {
    registry: cardRegistry('home', modules),
    seeds: modules.map((m) => m.card.key),
  };
}
