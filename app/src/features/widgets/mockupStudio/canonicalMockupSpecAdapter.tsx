/**
 * Converts a `mindlight-mockup` JSON spec into genuine production `CardRegistry` modules
 * (`defineCard`, real 10 `STENCIL_KINDS` face models, and real 7 `CanonicalStencilBody`
 * pop-up workbenches) so every agent mockup renders 100% identical to production UI.
 */
import {
  Award,
  CalendarRange,
  FileSpreadsheet,
  HandCoins,
  History,
  Layers,
  PiggyBank,
  ShieldCheck,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { cardRegistry, type CardModule, type CardRegistry } from '../grid/cardModule';
import { cardSize as s, defineCard } from '../grid/cardSizes';
import type { CrossWorkspaceCardLink } from '../grid/crossWorkspaceHop';
import type { CardPage } from '../grid/gridTypes';
import type { ExpandedCardStencil } from '../grid/stencils/expanded/expandedTypes';
import type { CardStencil, StencilKind } from '../grid/stencils/stencilTypes';
import {
  CANONICAL_POPUP_STENCIL_KINDS,
  type CanonicalPopupStencilKind,
  type CanonicalStencilSpec,
} from './canonicalStencilBodies';

export interface MockupStudioCardEntry {
  readonly key: string;
  readonly title: string;
  readonly page: CardPage;
  readonly faceStencil: StencilKind;
  readonly wide?: boolean;
  readonly figure: string;
  readonly chip?: string;
  readonly warn?: boolean;
  readonly line: string;
  readonly popupSentence: string;
  readonly popupSource: string;
  readonly popupSpec: CanonicalStencilSpec;
  readonly links: readonly CrossWorkspaceCardLink[];
}

export interface MockupStudioPageSpec {
  readonly page: CardPage;
  readonly title: string;
  readonly subtitle: string;
  readonly freshness: string;
  readonly brief: string;
  readonly cards: readonly MockupStudioCardEntry[];
}

export interface RealReactMockupSpec {
  readonly title: string;
  readonly defaultPage: CardPage;
  readonly defaultCardKey: string;
  readonly pages: readonly MockupStudioPageSpec[];
}

const ICONS_BY_STENCIL: Record<CanonicalPopupStencilKind, LucideIcon> = {
  ledger: Layers,
  pipeline: Award,
  schedule: CalendarRange,
  compliance: ShieldCheck,
  dossier: HandCoins,
  flow: FileSpreadsheet,
  stream: History,
};

function buildFaceStencil(entry: MockupStudioCardEntry): CardStencil {
  const status = entry.chip
    ? { label: entry.chip, tone: entry.warn ? ('warn' as const) : ('ok' as const) }
    : undefined;
  return {
    kind: 'figure',
    useModel: () => ({
      value: { display: entry.figure },
      status,
      line: entry.line,
    }),
  };
}

export function buildRegistryForMockupPage(
  pageSpec: MockupStudioPageSpec,
  onHopCard: (targetPage: CardPage, targetCardKey: string) => void,
): {
  readonly registry: CardRegistry;
  readonly seeds: readonly string[];
  readonly linksByCard: ReadonlyMap<string, readonly CrossWorkspaceCardLink[]>;
} {
  const linksByCard = new Map<string, readonly CrossWorkspaceCardLink[]>();
  const modules: CardModule[] = pageSpec.cards.map((entry) => {
    linksByCard.set(entry.key, entry.links);
    const icon =
      entry.page === 'finances' ? PiggyBank : (ICONS_BY_STENCIL[entry.popupSpec.stencil] ?? Layers);
    const size = entry.wide
      ? { min: s(2, 1), max: s(4, 2), presets: [s(2, 1), s(2, 2)], defaultSize: s(2, 1) }
      : { min: s(1, 1), max: s(2, 1), presets: [s(1, 1), s(2, 1)], defaultSize: s(1, 1) };

    const expanded: ExpandedCardStencil = {
      kind: 'dossier-split',
      shape: 'wide',
      useModel: () => {
        const items =
          entry.links.length > 0
            ? entry.links.map((lnk) => ({
                id: lnk.id,
                title: lnk.workspaceLabel,
                sub: lnk.detail,
                badge: lnk.targetPage,
              }))
            : [
                {
                  id: entry.key,
                  title: entry.title,
                  sub: entry.line,
                  badge: entry.popupSpec.primary.status,
                },
              ];
        return {
          headline: entry.popupSpec.primary.figure,
          statusPill: entry.popupSpec.primary.status,
          listTitle: entry.title,
          items,
          selectedId: items[0]?.id ?? null,
          detail: {
            eyebrow: entry.popupSource,
            title: entry.title,
            subtitle: entry.popupSentence,
            pairs: [
              {
                label: entry.popupSpec.primary.label || 'Primary',
                value: entry.popupSpec.primary.figure,
              },
              ...entry.popupSpec.secondary.map((sec) => ({ label: sec.label, value: sec.value })),
            ],
            actions: entry.links.map((lnk) => ({
              id: lnk.id,
              label: `Open ${lnk.workspaceLabel}`,
              tone: 'outline' as const,
            })),
          },
          handlers: {
            onAction: (ev) => {
              const target = entry.links.find((l) => l.id === ev.actionId);
              if (target) onHopCard(target.targetPage, target.targetCardKey);
            },
          },
          zeroLine: entry.popupSentence || 'No details recorded.',
        };
      },
    };

    return {
      card: defineCard({
        key: entry.key,
        title: entry.title,
        page: pageSpec.page,
        group: 'programs',
        size,
      }),
      icon,
      popup: {
        size: 'wide',
        sentence: entry.popupSentence,
        source: entry.popupSource,
      },
      useCardState: () => ({ status: 'ready' }),
      stencil: buildFaceStencil(entry),
      expanded,
    };
  });

  return {
    registry: cardRegistry(pageSpec.page, modules),
    seeds: pageSpec.cards.map((c) => c.key),
    linksByCard,
  };
}

/** Parses an external `mindlight-mockup` JSON spec into a `RealReactMockupSpec`. */
export function parseExternalMockupJson(rawJson: string): RealReactMockupSpec {
  const parsed: unknown = JSON.parse(rawJson);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Mockup JSON must be an object.');
  }
  const obj = parsed as Record<string, unknown>;
  if (Array.isArray(obj.pages)) {
    return parsed as RealReactMockupSpec;
  }
  const popupsObj = (obj.popups ?? {}) as Record<string, Record<string, unknown>>;
  const byPage = new Map<CardPage, MockupStudioCardEntry[]>();

  for (const [key, pop] of Object.entries(popupsObj)) {
    const rawWs = String(pop.workspace ?? 'programs')
      .trim()
      .toLowerCase();
    const page: CardPage =
      rawWs === 'finances' || rawWs === 'financials'
        ? 'finances'
        : rawWs === 'grants' || rawWs === 'donors' || rawWs === 'programs'
          ? rawWs
          : 'verification';
    const rawStencil = String(pop.stencil ?? 'ledger') as CanonicalPopupStencilKind;
    const stencil: CanonicalPopupStencilKind = CANONICAL_POPUP_STENCIL_KINDS.includes(rawStencil)
      ? rawStencil
      : 'ledger';
    const prim = (pop.primary ?? {}) as Record<string, unknown>;
    const sec = Array.isArray(pop.secondary)
      ? (pop.secondary as { label: string; value: string }[])
      : [];
    const rawLinks = Array.isArray(pop.links) ? (pop.links as Record<string, unknown>[]) : [];

    const entry: MockupStudioCardEntry = {
      key,
      title: String(pop.title ?? key),
      page,
      faceStencil: 'figure',
      wide: stencil === 'ledger' || stencil === 'pipeline',
      figure: String(prim.figure ?? 'Verified'),
      chip: typeof prim.status === 'string' ? prim.status : undefined,
      warn: Boolean(prim.warn),
      line: String(prim.label ?? pop.sentence ?? ''),
      popupSentence: String(pop.sentence ?? ''),
      popupSource: String(pop.provenance ?? pop.source ?? 'Governed organizational record.'),
      popupSpec: {
        ...(pop as unknown as CanonicalStencilSpec),
        stencil,
        page,
        primary: {
          figure: String(prim.figure ?? '0'),
          label: String(prim.label ?? ''),
          status: String(prim.status ?? 'Verified'),
          warn: Boolean(prim.warn),
        },
        secondary: sec,
      },
      links: rawLinks.map((lnk, idx) => {
        const targetKey = String(lnk.targetPopup ?? '');
        const targetPop = popupsObj[targetKey];
        const tWs = String(targetPop?.workspace ?? lnk.workspace ?? 'grants')
          .trim()
          .toLowerCase();
        const targetPage: CardPage =
          tWs === 'finances' || tWs === 'financials'
            ? 'finances'
            : tWs === 'grants' || tWs === 'donors' || tWs === 'programs'
              ? tWs
              : 'verification';
        return {
          id: `${key}-link-${idx}`,
          targetPage,
          targetCardKey: targetKey || 'awards',
          workspaceLabel: String(lnk.label ?? 'Connected'),
          detail: String(lnk.detail ?? ''),
        };
      }),
    };

    const existing = byPage.get(page) ?? [];
    existing.push(entry);
    byPage.set(page, existing);
  }

  if (byPage.size === 0) {
    throw new Error('JSON spec must include at least one popup or page.');
  }

  const pages: MockupStudioPageSpec[] = [...byPage.entries()].map(([page, cards]) => ({
    page,
    title: page.charAt(0).toUpperCase() + page.slice(1),
    subtitle: String(obj.title ?? 'Canonical stencil preview'),
    freshness: 'Fixture preview on production components',
    brief: cards[0]?.popupSentence ?? 'Select any card to inspect its canonical pop-up stencil.',
    cards,
  }));

  return {
    title: String(obj.title ?? 'Mockup Preview'),
    defaultPage: pages[0].page,
    defaultCardKey: pages[0].cards[0].key,
    pages,
  };
}
