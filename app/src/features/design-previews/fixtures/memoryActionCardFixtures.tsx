/**
 * Interactive Memory Action Card fixtures for `/__previews/memory-and-phil?tab=memory`.
 */
import { Building2, FileStack, Sparkles } from 'lucide-react';
import {
  cardRegistry,
  cardSize,
  defineCard,
  type CardModule,
  type CardRegistry,
  type CardState,
  type LayoutSeed,
} from '@features/widgets';
import { MEMORY_PREVIEW_EXTRA_MODULES } from './memoryActionCardExtraFixtures';
import { MemoryPreviewProvider, useMemoryPreview } from './memoryPreviewData';

export { MemoryPreviewProvider, useMemoryPreview };

const READY: CardState = { status: 'ready' };
const wide = cardSize(2, 1);

const mkCard = (key: string, title: string, span: ReturnType<typeof cardSize>) =>
  defineCard({ key, title, page: 'home', group: 'programs', size: { min: span, max: span } });

export const MEMORY_PREVIEW_MODULES: readonly CardModule[] = [
  {
    card: mkCard('confirm', 'Phil wants to save', wide),
    icon: Sparkles,
    popup: {
      size: 'lg',
      sentence: 'Extracted facts waiting for your confirmation.',
      source: 'Exact page and sheet provenance.',
    },
    useCardState: () => READY,
    stencil: {
      kind: 'actions',
      useModel: () => {
        const { candidates } = useMemoryPreview();
        return {
          total: candidates.length,
          unit: 'to confirm',
          items: candidates.map((c) => ({
            id: c.id,
            title: c.fact,
            detail: c.source,
            status: { label: c.targetCard, tone: 'warn' as const },
          })),
          zeroLine: 'Every extracted fact has been reviewed.',
        };
      },
    },
    expanded: {
      kind: 'action-queue',
      shape: 'compact',
      useModel: () => {
        const { candidates, confirmCandidate, skipCandidate } = useMemoryPreview();
        return {
          kpis: [{ label: 'Waiting', value: String(candidates.length) }],
          rows: candidates.map((c) => ({
            id: c.id,
            primary: c.fact,
            secondary: c.source,
            chip: c.targetCard,
            amount: '',
            actions: [
              { id: 'confirm', label: 'Confirm', tone: 'primary' as const },
              { id: 'dismiss', label: 'Dismiss', tone: 'outline' as const },
            ],
          })),
          handlers: {
            onAction: (ev) => {
              if (!ev.itemId) return;
              if (ev.actionId === 'confirm') confirmCandidate(ev.itemId);
              else if (ev.actionId === 'dismiss') skipCandidate(ev.itemId);
            },
          },
          zeroLine: 'Every extracted fact has been reviewed.',
        };
      },
    },
  },
  {
    card: mkCard('files', 'Files and uploads', wide),
    icon: FileStack,
    popup: {
      size: 'lg',
      sentence: 'Photos, Excel, CSV, Word, Slides, massive and small PDFs, and connected drives.',
      source: 'Stored in org vault.',
    },
    useCardState: () => READY,
    stencil: {
      kind: 'checklist',
      useModel: () => {
        const { assets } = useMemoryPreview();
        const ready = assets.filter((a) => a.mode !== 'indexing').length;
        return {
          done: ready,
          total: assets.length,
          items: assets.map((a) => ({
            id: a.id,
            title: a.name,
            detail: a.detail,
            state: a.mode === 'indexing' ? ('due' as const) : ('done' as const),
            due: a.mode === 'indexing' ? '61%' : 'Ready',
          })),
          zeroLine: 'Upload files or connect a platform.',
        };
      },
    },
    expanded: {
      kind: 'dossier-split',
      shape: 'wide',
      useModel: () => {
        const { assets } = useMemoryPreview();
        return {
          listTitle: 'Files and uploads',
          items: assets.map((a) => ({
            id: a.id,
            title: a.name,
            sub: a.detail,
            badge: a.mode === 'indexing' ? '61%' : 'Ready',
          })),
          selectedId: assets[0]?.id ?? null,
          detail: assets[0]
            ? {
                eyebrow: 'Stored in org vault.',
                title: assets[0].name,
                subtitle: assets[0].detail,
                pairs: [{ label: 'Status', value: assets[0].mode }],
                actions: [],
              }
            : null,
          zeroLine: 'Upload files or connect a platform.',
        };
      },
    },
  },
  {
    card: mkCard('who', 'Who we are', wide),
    icon: Building2,
    popup: {
      size: 'lg',
      sentence: 'Legal identity, EIN, mission, and service area.',
      source: 'From org profile and IRS letter.',
    },
    useCardState: () => READY,
    stencil: {
      kind: 'checklist',
      useModel: () => {
        const { foundedYear } = useMemoryPreview();
        return {
          done: foundedYear ? 5 : 4,
          total: 5,
          items: [
            {
              id: 'founded',
              title: foundedYear ? `Founded ${foundedYear}` : 'Founded year',
              detail: foundedYear ? 'Confirmed from IRS letter' : 'Staged in Phil wants to save',
              state: foundedYear ? ('done' as const) : ('due' as const),
            },
            {
              id: 'ein',
              title: 'EIN 94-3281940 · 501c3',
              detail: 'Fremont & Alameda County, CA',
              state: 'done' as const,
            },
          ],
          zeroLine: 'No profile facts recorded yet.',
        };
      },
    },
    expanded: {
      kind: 'dossier-split',
      shape: 'compact',
      useModel: () => ({
        listTitle: 'Who we are',
        items: [
          {
            id: 'org-identity',
            title: 'Bay Area Community Food & Family Network',
            sub: 'EIN 94-3281940 (Verified 501c3)',
            badge: '501c3',
          },
        ],
        selectedId: 'org-identity',
        detail: {
          eyebrow: 'From org profile and IRS letter.',
          title: 'Bay Area Community Food & Family Network',
          subtitle: 'Provides mobile pantry produce and food recovery across Alameda County.',
          pairs: [
            { label: 'Legal name', value: 'Bay Area Community Food & Family Network' },
            { label: 'EIN', value: '94-3281940 (Verified 501c3)' },
            { label: 'Service area', value: 'Fremont, Newark, Union City, East Oakland' },
          ],
          actions: [],
        },
        zeroLine: 'No profile facts recorded yet.',
      }),
    },
  },
  ...MEMORY_PREVIEW_EXTRA_MODULES,
];

export const MEMORY_PREVIEW_REGISTRY: CardRegistry = cardRegistry('home', MEMORY_PREVIEW_MODULES);
export const MEMORY_PREVIEW_SEEDS: readonly LayoutSeed[] = MEMORY_PREVIEW_MODULES.map(
  (m) => m.card.key,
);
