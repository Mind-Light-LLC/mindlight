/**
 * Interactive Phil Tab Action Card fixtures for `/__previews/memory-and-phil?tab=phil`.
 */
import {
  Activity,
  Bot,
  Loader,
  MessageSquare,
  PlugZap,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import {
  cardRegistry,
  cardSize,
  defineCard,
  type CardModule,
  type CardRegistry,
  type CardState,
  type LayoutSeed,
} from '@features/widgets';
import { PhilTabPreviewProvider, usePhilTabPreview, type PhilPreviewRole } from './philPreviewData';

export { PhilTabPreviewProvider, usePhilTabPreview, type PhilPreviewRole };

const READY: CardState = { status: 'ready' };
const one = cardSize(1, 1);
const wide = cardSize(2, 1);
const largeRect = cardSize(4, 2);

export function buildPhilPreviewModules(role: PhilPreviewRole): readonly CardModule[] {
  const isAdmin = role === 'admin';
  return [
    {
      card: defineCard({
        key: 'connections',
        title: 'Connections',
        page: 'home',
        group: 'programs',
        size: { min: one, max: one },
      }),
      icon: PlugZap,
      popup: {
        size: 'lg',
        sentence: 'Platforms, messaging doors, and outside MCP agents connected to Phil.',
        source: 'Workspace connections.',
      },
      useCardState: () => READY,
      stencil: {
        kind: 'checklist',
        useModel: () => {
          const { connections } = usePhilTabPreview();
          return {
            done: connections.filter((c) => c.enabled).length,
            total: connections.length,
            items: connections.map((c) => ({
              id: c.id,
              title: c.category === 'agent' ? 'Claude & Copilot (MCP)' : c.name,
              state: c.enabled ? ('done' as const) : ('todo' as const),
            })),
            zeroLine: 'No platforms connected.',
          };
        },
      },
      expanded: {
        kind: 'action-queue',
        shape: 'compact',
        useModel: () => {
          const { connections, toggleConnection } = usePhilTabPreview();
          return {
            kpis: [
              {
                label: 'Connected',
                value: `${connections.filter((c) => c.enabled).length} of ${connections.length}`,
              },
            ],
            rows: connections.map((c) => ({
              id: c.id,
              primary: c.name,
              secondary: c.detail,
              chip: c.enabled ? 'Connected' : 'Paused',
              amount: '',
              actions: [
                {
                  id: 'toggle',
                  label: c.enabled ? 'Pause' : 'Connect',
                  tone: c.enabled ? ('outline' as const) : ('primary' as const),
                },
              ],
            })),
            handlers: {
              onAction: (ev) => {
                if (ev.actionId === 'toggle' && ev.itemId) toggleConnection(ev.itemId);
              },
            },
            zeroLine: 'No platforms connected.',
          };
        },
      },
    },
    {
      card: defineCard({
        key: 'guardrails',
        title: 'Guardrails',
        page: 'home',
        group: 'programs',
        size: { min: one, max: one },
      }),
      icon: ShieldCheck,
      popup: {
        size: 'lg',
        sentence: 'Autonomy ceilings and human verification gates.',
        source: 'Governed write gate.',
      },
      useCardState: () => READY,
      stencil: {
        kind: 'checklist',
        useModel: () => {
          const { ceiling, paused } = usePhilTabPreview();
          return {
            done: paused ? 0 : 4,
            total: 4,
            items: [
              {
                id: 'g-mode',
                title: paused ? 'Phil paused' : `${ceiling} ceiling · Web verify on`,
                state: paused ? ('blocked' as const) : ('done' as const),
              },
            ],
            zeroLine: 'Guardrails active.',
          };
        },
      },
      expanded: {
        kind: 'dossier-split',
        shape: 'compact',
        useModel: () => {
          const { ceiling, paused, togglePaused } = usePhilTabPreview();
          return {
            statusPill: paused ? 'Paused' : ceiling,
            listTitle: 'Guardrails',
            items: [
              {
                id: 'ceiling',
                title: 'Autonomy ceiling',
                sub: 'Human verification gates',
                badge: paused ? 'Paused' : ceiling,
              },
            ],
            selectedId: 'ceiling',
            detail: {
              eyebrow: 'Governed write gate.',
              title: 'Guardrails',
              subtitle: 'Autonomy ceilings and human verification gates.',
              pairs: [
                { label: 'Ceiling', value: ceiling },
                { label: 'Status', value: paused ? 'Paused' : 'Active' },
              ],
              actions: [
                {
                  id: 'toggle-pause',
                  label: paused ? 'Resume Phil' : 'Pause Phil',
                  tone: paused ? ('primary' as const) : ('outline' as const),
                },
              ],
            },
            handlers: {
              onAction: (ev) => {
                if (ev.actionId === 'toggle-pause') togglePaused();
              },
            },
            zeroLine: 'Guardrails active.',
          };
        },
      },
    },
    {
      card: defineCard({
        key: 'activity',
        title: isAdmin ? 'Activity' : 'Your activity',
        page: 'home',
        group: 'programs',
        size: { min: wide, max: wide },
      }),
      icon: Activity,
      popup: {
        size: 'lg',
        sentence: isAdmin
          ? 'All organization turns and shared admin governance updates.'
          : 'Your own Phil runs plus shared admin governance updates.',
        source: isAdmin ? 'Admin org log.' : 'Scoped to your account.',
      },
      useCardState: () => READY,
      stencil: {
        kind: 'feed',
        useModel: () => ({
          entries: isAdmin
            ? [
                {
                  id: 'act-admin-share',
                  title:
                    'Maya Lin (Admin) enabled Claude MCP read + stage access (Shared with team)',
                  detail: 'Connections · Visible to all members',
                  at: '2026-12-11T08:52:00Z',
                  when: '11m ago',
                },
                {
                  id: 'act-rosa',
                  title: 'Rosa Tran staged Alameda County Q4 report draft from Grants',
                  detail: 'Workspace · Cited 2 files',
                  at: '2026-12-11T08:30:00Z',
                  when: '33m ago',
                },
              ]
            : [
                {
                  id: 'act-admin-shared-to-user',
                  title: 'Admin update: Maya Lin enabled Claude MCP read + stage access',
                  detail: 'Shared admin governance notice',
                  at: '2026-12-11T08:52:00Z',
                  when: '11m ago',
                },
                {
                  id: 'act-my-own',
                  title: 'You asked Phil to index HUD Continuum NOFO FY27 (318 pages)',
                  detail: 'Workspace · Operating now',
                  at: '2026-12-11T08:40:00Z',
                  when: '23m ago',
                },
              ],
          span: 'today',
          zeroLine: 'No activity recorded today.',
        }),
      },
      expanded: {
        kind: 'dossier-split',
        shape: 'compact',
        useModel: () => ({
          listTitle: isAdmin ? 'Activity' : 'Your activity',
          items: isAdmin
            ? [
                {
                  id: 'act-1',
                  title: 'Maya Lin (Admin) enabled Claude MCP read + stage access',
                  sub: 'Shared to team · 8:52 AM',
                  badge: 'Admin',
                },
                {
                  id: 'act-2',
                  title: 'Rosa Tran staged Alameda County Q4 report draft',
                  sub: 'Workspace · 8:30 AM',
                  badge: 'Grants',
                },
              ]
            : [
                {
                  id: 'act-1',
                  title: 'Maya Lin (Admin) enabled Claude MCP read + stage access',
                  sub: 'Admin governance · 8:52 AM',
                  badge: 'Shared',
                },
                {
                  id: 'act-2',
                  title: 'You started HUD Continuum NOFO 318p PDF scan',
                  sub: 'Your run · 8:40 AM',
                  badge: 'Running',
                },
              ],
          selectedId: 'act-1',
          detail: {
            eyebrow: isAdmin ? 'Admin org log.' : 'Scoped to your account.',
            title: isAdmin ? 'Organization activity' : 'Your activity',
            subtitle: 'Recent Phil turns and shared governance updates.',
            pairs: [],
            actions: [],
          },
          zeroLine: 'No activity recorded today.',
        }),
      },
    },
    {
      card: defineCard({
        key: 'chats',
        title: 'Your chats',
        page: 'home',
        group: 'programs',
        size: { min: largeRect, max: largeRect },
      }),
      icon: MessageSquare,
      popup: {
        size: 'lg',
        sentence: 'Your conversations with live progress on ongoing work.',
        source: 'Scoped to your threads.',
      },
      useCardState: () => READY,
      stencil: {
        kind: 'actions',
        useModel: () => {
          const { chats } = usePhilTabPreview();
          const operatingCount = chats.filter((c) => c.operating).length;
          return {
            total: operatingCount,
            unit:
              operatingCount === 1
                ? 'chat operating now · 4 recent'
                : 'chats operating now · 4 recent',
            items: chats.map((c) => ({
              id: c.id,
              title: c.title,
              detail: c.preview,
              icon: c.operating ? Loader : c.channel === 'iMessage' ? Smartphone : Bot,
              status: c.operating
                ? { label: c.when, tone: 'warn' as const }
                : { label: `${c.when} · ${c.channel}`, tone: 'quiet' as const },
            })),
            zeroLine: 'No conversations yet.',
            action: { label: 'View all chats and live operations' },
          };
        },
      },
      expanded: {
        kind: 'dossier-split',
        shape: 'wide',
        useModel: () => {
          const { chats } = usePhilTabPreview();
          return {
            listTitle: 'Your chats',
            items: chats.map((c) => ({
              id: c.id,
              title: c.title,
              sub: c.preview,
              badge: c.operating ? 'Operating' : c.when,
            })),
            selectedId: chats[0]?.id ?? null,
            detail: chats[0]
              ? {
                  eyebrow: `${chats[0].channel} · ${chats[0].when}`,
                  title: chats[0].title,
                  subtitle: chats[0].preview,
                  pairs: [{ label: 'Channel', value: chats[0].channel }],
                  actions: [],
                }
              : null,
            zeroLine: 'No conversations yet.',
          };
        },
      },
    },
  ];
}

export function buildPhilPreviewRegistry(role: PhilPreviewRole): {
  readonly registry: CardRegistry;
  readonly seeds: readonly LayoutSeed[];
} {
  const modules = buildPhilPreviewModules(role);
  return { registry: cardRegistry('home', modules), seeds: modules.map((m) => m.card.key) };
}
