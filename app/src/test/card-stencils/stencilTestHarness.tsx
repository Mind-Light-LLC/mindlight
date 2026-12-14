import { act, within } from '@testing-library/react';
import { Inbox } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { expect, vi } from 'vitest';
import {
  STENCIL_KINDS,
  cardSize,
  defineCard,
  sizeClass,
  type CardDefinition,
  type CardPage,
  type CardSlot,
  type CardState,
  type CardStencil,
  type ExpandedCardStencil,
  type StencilCardModule,
  type StencilKind,
  type StencilModels,
} from '@features/widgets';
import { mediaBelow } from '@styles/breakpoints';
import {
  INLINE_WRITE_BUTTON_RE,
  RAW_CODE_PATTERNS,
  VALID_SIZE_CLASSES,
  VALID_TONES,
  assertSummaryFaceRules,
  collectElementText,
  extractButtonActionText,
} from './invariantPatterns';

export const TEST_STILL_CONTROLS: CardSlot['controls'] = {
  arranging: false,
  busy: null,
  handle: null,
  onNextSize: null,
  onCornerDown: null,
};

const DEFAULT_CARD = defineCard({
  key: 'harness-card',
  title: 'Harness card',
  page: 'home',
  group: 'programs',
  hasSummaryFace: true,
  size: { min: cardSize(1, 1), max: cardSize(4, 2) },
});

const NOOP_EXPANDED: ExpandedCardStencil = {
  kind: 'dossier-split',
  shape: 'compact',
  useModel: () => ({
    listTitle: 'Details',
    items: [],
    selectedId: null,
    detail: null,
    zeroLine: 'No details recorded.',
  }),
};

export function makeTestCard(overrides: {
  key?: string;
  title?: string;
  page?: CardPage;
  group?: CardDefinition['group'];
  hasSummaryFace?: boolean;
  fixed?: boolean;
}): CardDefinition {
  return defineCard({
    key: overrides.key ?? 'test-card',
    title: overrides.title ?? 'Test card',
    page: overrides.page ?? 'home',
    group: overrides.group ?? 'programs',
    hasSummaryFace: overrides.hasSummaryFace ?? true,
    size: overrides.fixed ? 'fixed' : { min: cardSize(1, 1), max: cardSize(4, 2) },
  });
}

export const SAMPLE_WEEK = [
  { date: '2026-12-07', weekday: 'Mon', day: 7, count: 2, today: true },
  { date: '2026-12-08', weekday: 'Tue', day: 8, count: 1 },
  { date: '2026-12-09', weekday: 'Wed', day: 9, count: 0 },
  { date: '2026-12-10', weekday: 'Thu', day: 10, count: 0 },
  { date: '2026-12-11', weekday: 'Fri', day: 11, count: 0 },
  { date: '2026-12-12', weekday: 'Sat', day: 12, count: 0 },
  { date: '2026-12-13', weekday: 'Sun', day: 13, count: 0 },
] as const;

const okTag = { label: 'On track', tone: 'ok' } as const;
const act1 = { id: 'act-1', title: 'Review grant report' };
const feed1 = { id: 'f-1', title: 'Gift arrived', at: '2026-12-07T08:00:00Z', when: 'Today' };
const stage1 = { id: 'draft', label: 'Drafting', count: 3, amount: '$45K' };
const cal1 = { id: 'c-1', title: 'Board call', date: '2026-12-07', when: 'Today' };
const ring1 = { id: 'unrestricted', label: 'Unrestricted', display: '64%', pct: 64 };
const mem1 = {
  id: 'r-1',
  title: 'Jordan Alvarez',
  status: { label: 'Active', tone: 'ok' } as const,
};

export const SAMPLE_MODELS: StencilModels = {
  figure: { value: { display: '$48,200' }, status: okTag, line: '3 accounts.' },
  actions: { total: 2, unit: 'waiting', items: [act1], zeroLine: 'None.' },
  feed: { entries: [feed1], span: 'this week', zeroLine: 'Quiet week.' },
  pipeline: { stages: [stage1], line: '3 active', zeroLine: 'No active grants.' },
  calendar: { week: [...SAMPLE_WEEK], entries: [cal1], zeroLine: 'Clear.' },
  chart: {
    headline: { display: '$100K' },
    plot: { variant: 'donut', rings: [ring1] },
    plotLabel: 'Funds',
    zeroLine: 'No data.',
  },
  checklist: {
    done: 1,
    total: 2,
    items: [{ id: 'k-1', title: 'Confirm EIN', state: 'due' }],
    zeroLine: 'No tasks.',
  },
  roster: {
    total: 12,
    unit: 'volunteers',
    members: [mem1],
    byStatus: [{ label: 'Active', tone: 'ok', count: 12 }],
    zeroLine: 'No volunteers.',
  },
  goal: {
    value: { display: '$84,500' },
    target: 'of $120,000',
    pct: 70,
    line: 'Ends Mar 31.',
    status: { label: 'On pace', tone: 'ok' },
  },
  setup: {
    title: 'Start program',
    message: 'Pick starter plan.',
    start: { label: 'Start a program', run: vi.fn() },
    steps: [{ label: 'Name', done: true }],
  },
};

export function slotAt(
  colSpan: number,
  rowSpan: number,
  overrides: Partial<CardSlot> = {},
): CardSlot {
  const size = cardSize(colSpan, rowSpan);
  return {
    card: overrides.card ?? DEFAULT_CARD,
    visibility: overrides.visibility ?? 'full',
    savedSize: overrides.savedSize ?? size,
    size,
    sizeClass: overrides.sizeClass ?? sizeClass(size),
    lifted: overrides.lifted ?? false,
    controls: overrides.controls ?? TEST_STILL_CONTROLS,
  };
}

export function makeStencilModule<K extends StencilKind>(
  kind: K,
  modelOrHook: StencilModels[K] | CardStencil['useModel'],
  overrides: {
    card?: CardDefinition;
    icon?: LucideIcon;
    state?: CardState;
    expanded?: ExpandedCardStencil;
    sentence?: string;
    picture?: boolean;
    viewOnly?: StencilCardModule['viewOnly'];
  } = {},
): StencilCardModule {
  const useModel =
    typeof modelOrHook === 'function'
      ? (modelOrHook as CardStencil['useModel'])
      : () => modelOrHook;
  return {
    card: overrides.card ?? DEFAULT_CARD,
    icon: overrides.icon ?? Inbox,
    popup: {
      size: 'lg',
      sentence: overrides.sentence ?? 'Inspect the underlying records for this card.',
      picture: overrides.picture,
    },
    useCardState: () => overrides.state ?? { status: 'ready' },
    stencil: { kind, useModel } as CardStencil,
    expanded: overrides.expanded ?? NOOP_EXPANDED,
    viewOnly: overrides.viewOnly,
  };
}

export function stubPhoneViewport(initialPhone: boolean): {
  setPhone: (next: boolean) => void;
  restore: () => void;
} {
  let matches = initialPhone;
  const phoneMedia = mediaBelow('sm');
  const listeners = new Set<() => void>();
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      media: query,
      get matches() {
        return query === phoneMedia ? matches : false;
      },
      onchange: null,
      addEventListener: (_event: string, fn: () => void) => listeners.add(fn),
      removeEventListener: (_event: string, fn: () => void) => listeners.delete(fn),
      addListener: (fn: () => void) => listeners.add(fn),
      removeListener: (fn: () => void) => listeners.delete(fn),
      dispatchEvent: () => true,
    })),
  );
  return {
    setPhone: (next: boolean) => {
      matches = next;
      act(() => {
        for (const fn of listeners) fn();
      });
    },
    restore: () => {
      listeners.clear();
      vi.unstubAllGlobals();
    },
  };
}

const VALID_STENCIL_SET = new Set<string>(STENCIL_KINDS);

export function assertStencilInvariants(
  root: HTMLElement,
  options: { readonly expectArranging?: boolean; readonly expectSummary?: boolean } = {},
): number {
  const faces = [...root.querySelectorAll<HTMLElement>('[data-stencil]')].filter(
    (e) => e.tagName !== 'SECTION',
  );
  for (const face of faces) {
    const kind = face.getAttribute('data-stencil') ?? '';
    const size = face.getAttribute('data-size') ?? '';
    expect(VALID_STENCIL_SET.has(kind)).toBe(true);
    expect(VALID_SIZE_CLASSES.has(size)).toBe(true);
    expect(['full', 'summary']).toContain(face.getAttribute('data-visibility'));
    for (const chip of face.querySelectorAll<HTMLElement>('[data-tone]')) {
      expect(VALID_TONES.has(chip.getAttribute('data-tone') ?? '')).toBe(true);
    }
    const text = collectElementText(face);
    expect(text).not.toContain('\u2014');
    for (const pattern of RAW_CODE_PATTERNS) expect(text).not.toMatch(pattern);
    const buttons = within(face).queryAllByRole('button');
    if (options.expectArranging) expect(buttons).toHaveLength(0);
    if (options.expectSummary) assertSummaryFaceRules(kind, size, text, buttons);
    for (const button of buttons) {
      expect(extractButtonActionText(button)).not.toMatch(INLINE_WRITE_BUTTON_RE);
      expect(button.querySelector('button, a')).toBeNull();
    }
  }
  return faces.length;
}
