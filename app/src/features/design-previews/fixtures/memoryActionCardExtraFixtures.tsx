/**
 * Static record Action Card modules for `/__previews/card-grid?surface=memory`.
 */
import { ChartColumn, HandCoins, Layers, PenLine, Quote, Users } from 'lucide-react';
import {
  cardSize,
  defineCard,
  type CardModule,
  type CardState,
  type ExpandedCardStencil,
} from '@features/widgets';

function staticDossier(
  title: string,
  eyebrow: string,
  pairs: readonly { readonly label: string; readonly value: string }[],
): ExpandedCardStencil {
  return {
    kind: 'dossier-split',
    shape: 'compact',
    useModel: () => ({
      listTitle: title,
      items: pairs.map((p, i) => ({
        id: `${title}-${i}`,
        title: p.label,
        sub: p.value,
        badge: 'Record',
      })),
      selectedId: `${title}-0`,
      detail: { eyebrow, title, subtitle: eyebrow, pairs, actions: [] },
      zeroLine: `No ${title.toLowerCase()} recorded yet.`,
    }),
  };
}

const READY: CardState = { status: 'ready' };
const one = cardSize(1, 1);
const wide = cardSize(2, 1);

const mkCard = (key: string, title: string, span: ReturnType<typeof cardSize>) =>
  defineCard({ key, title, page: 'home', group: 'programs', size: { min: span, max: span } });

export const MEMORY_PREVIEW_EXTRA_MODULES: readonly CardModule[] = [
  {
    card: defineCard({
      key: 'yearly',
      title: 'Yearly numbers',
      page: 'home',
      group: 'money-totals',
      size: { min: wide, max: wide },
    }),
    icon: ChartColumn,
    popup: {
      size: 'lg',
      sentence: 'Audited revenue, expenses, and books.',
      source: 'FY25 Audited Financials.pdf · Page 4.',
    },
    useCardState: () => READY,
    stencil: {
      kind: 'figure',
      useModel: () => ({
        value: { display: '$2,098,861', unit: 'FY25 audited revenue' },
        status: { label: 'FY25 Audit', tone: 'ok' as const },
        line: 'Expenses $2,082,962 · Unrestricted net +$15,899',
      }),
    },
    expanded: staticDossier('Yearly numbers', 'FY25 Audited Financials.pdf · Page 4.', [
      {
        label: 'FY25 Audited Revenue',
        value: '$2,098,861 (FY25-Audited-Financials-214p.pdf · p. 4)',
      },
      { label: 'FY25 Audited Expenses', value: '$2,082,962 (Program share 84.2%)' },
      {
        label: 'FY24 Form 990 Tax Filing',
        value: '$1,940,115 (Historical tax filing, not operating budget)',
      },
    ]),
  },
  {
    card: mkCard('programs', 'Programs', one),
    icon: Layers,
    popup: { size: 'lg', sentence: 'Active programs on record.', source: 'Synced with Programs.' },
    useCardState: () => READY,
    stencil: {
      kind: 'figure',
      useModel: () => ({
        value: { display: '4', unit: 'running' },
        line: 'Mobile Pantry, Food Recovery, Distribution, Education',
      }),
    },
    expanded: staticDossier('Programs', 'Synced with Programs.', [
      { label: 'Mobile Pantry Distribution', value: 'Active · 1,240 households/mo' },
      { label: 'Food Recovery', value: 'Active · 38 grocers & farms' },
    ]),
  },
  {
    card: mkCard('team', 'Board and team', one),
    icon: Users,
    popup: {
      size: 'lg',
      sentence: 'Board roster, staff seats, and field lines.',
      source: 'Synced with Team.',
    },
    useCardState: () => READY,
    stencil: {
      kind: 'figure',
      useModel: () => ({
        value: { display: '5', unit: 'board' },
        line: '4 staff · 2 verified field lines',
      }),
    },
    expanded: staticDossier('Board and team', 'Synced with Team.', [
      { label: 'Board of Directors', value: '5 voting members · Chair Ana Ruiz' },
      { label: 'Active Staff Seats', value: '4 seats · 2 program field lines' },
    ]),
  },
  {
    card: mkCard('funding', 'Funders and grants', wide),
    icon: HandCoins,
    popup: {
      size: 'lg',
      sentence: 'Active awards and reporting deadlines.',
      source: 'Synced with Grants.',
    },
    useCardState: () => READY,
    stencil: {
      kind: 'pipeline',
      useModel: () => ({
        stages: [
          { id: 'research', label: 'NOFO review', count: 2, amount: '$250K' },
          { id: 'submitted', label: 'Submitted', count: 2, amount: '$140K' },
          { id: 'awarded', label: 'Active awards', count: 2, amount: '$250K' },
        ],
        line: '$640K across 6 grants · Next report due Jan 15',
        zeroLine: 'No grants recorded yet.',
      }),
    },
    expanded: staticDossier('Funders and grants', 'Synced with Grants.', [
      {
        label: 'Alameda County Food Security Award',
        value: '$150,000 active · Q4 report due Jan 15',
      },
      { label: 'HUD Continuum FY27 NOFO', value: '$200,000 in review · 318p PDF indexing' },
    ]),
  },
  {
    card: mkCard('stories', 'Results and stories', wide),
    icon: Quote,
    popup: {
      size: 'lg',
      sentence: 'Verified outcome metrics and consented quotes.',
      source: 'From Programs and uploaded decks.',
    },
    useCardState: () => READY,
    stencil: {
      kind: 'feed',
      useModel: () => ({
        entries: [
          {
            id: 'st-1',
            title: '48,200 fresh meals distributed in Q4 (+18% YoY)',
            detail: 'Board Impact Deck FY26.pptx · Slide 9',
            at: '2026-12-10T18:00:00Z',
            when: 'Yesterday',
          },
          {
            id: 'st-2',
            title: '3 consented neighbor quotes verified for grant narratives',
            detail: 'Community-Food-Hub-Case-Narrative.docx · p. 11',
            at: '2026-12-08T15:00:00Z',
            when: 'Dec 8',
          },
        ],
        span: 'this quarter',
        zeroLine: 'No outcomes recorded yet.',
      }),
    },
    expanded: staticDossier('Results and stories', 'From Programs and uploaded decks.', [
      { label: 'Q4 Meals Distributed', value: '48,200 meals' },
      { label: 'Consented Quotes', value: '3 neighbor stories cleared for external packets' },
    ]),
  },
  {
    card: mkCard('rules', 'House rules', wide),
    icon: PenLine,
    popup: {
      size: 'lg',
      sentence: 'Words your organization uses and avoids.',
      source: 'Set by owners and admins.',
    },
    useCardState: () => READY,
    stencil: {
      kind: 'checklist',
      useModel: () => ({
        done: 6,
        total: 6,
        items: [
          {
            id: 'r-1',
            title: 'Say neighbors or community members, never clients',
            state: 'done' as const,
          },
          {
            id: 'r-2',
            title: 'Never store immigration status or unredacted case notes',
            state: 'done' as const,
          },
        ],
        zeroLine: 'No house rules set.',
      }),
    },
    expanded: staticDossier('House rules', 'Set by owners and admins.', [
      { label: 'Terminology', value: 'Say "neighbors", never "clients"' },
      {
        label: 'Privacy boundary',
        value: 'Never store immigration status or survivor location notes',
      },
    ]),
  },
];
