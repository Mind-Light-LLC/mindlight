import { createContext, useContext } from 'react';
import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cardSize as s, defineCard } from '@features/widgets';
import type {
  CardDefinition,
  CardModule,
  CardPage,
  CardSize,
  CardSizeClass,
  CardStencil,
  CardViewer,
} from '@features/widgets';

export interface DemoApprovalContextValue {
  approvedKeys: ReadonlySet<string>;
  onApprove: (cardKey: string) => void;
}

const DemoApprovalContext = createContext<DemoApprovalContextValue>({
  approvedKeys: new Set(),
  onApprove: () => undefined,
});

export const DemoApprovalProvider = DemoApprovalContext.Provider;

export function useDemoApproval(): DemoApprovalContextValue {
  return useContext(DemoApprovalContext);
}

export interface CommunityCardInput {
  key: string;
  placementKey?: string;
  title: string;
  page: CardPage;
  group: CardDefinition['group'];
  icon: LucideIcon;
  defaultSize: CardSize;
  presets?: readonly CardSize[];
  fixed?: boolean;
  pill?: string;
  pillOk?: boolean;
  approvable?: boolean;
  sub: string;
  sentence: string;
  source: string;
  viewOnly?: (viewer: CardViewer) => string | null;
  renderStat?: () => ReactNode;
  renderChart?: (sizeClass: CardSizeClass) => ReactNode;
  stencil?: CardStencil;
  detailCols: readonly string[];
  detailRows: readonly (readonly string[])[];
  agentNote?: string;
}

export function makeCommunityCard(input: CommunityCardInput): CardModule {
  const approvalKey = input.placementKey ?? input.key;
  const presets = input.presets ?? [s(1, 1), s(2, 1), s(2, 2)];
  const min = presets[0] ?? input.defaultSize;
  const max = presets[presets.length - 1] ?? input.defaultSize;

  const card = defineCard({
    key: input.key,
    title: input.title,
    page: input.page,
    group: input.group,
    hasSummaryFace: true,
    ...(input.fixed
      ? { size: 'fixed' as const }
      : { size: { min, max, presets, defaultSize: input.defaultSize } }),
  });

  return {
    card,
    icon: input.icon,
    popup: { size: 'lg', sentence: input.sentence, source: input.source },
    useCardState: () => ({ status: 'ready' }),
    stencil: input.stencil ?? {
      kind: 'figure',
      useModel: () => {
        const { approvedKeys } = useDemoApproval();
        const isApproved = approvedKeys.has(approvalKey);
        return {
          value: { display: input.detailRows[0]?.[input.detailRows[0].length - 1] ?? input.title },
          status: input.pill
            ? {
                label: isApproved ? 'Approved' : input.pill,
                tone: isApproved || input.pillOk ? ('ok' as const) : ('warn' as const),
              }
            : undefined,
          line: input.sub || input.sentence,
        };
      },
    },
    expanded: {
      kind: 'dossier-split',
      shape: 'compact',
      useModel: (ctx) => {
        const { approvedKeys, onApprove } = useDemoApproval();
        const isApproved = approvedKeys.has(approvalKey);
        const items = input.detailRows.map((row, index) => ({
          id: `${approvalKey}-row-${index}`,
          title: row[0] ?? input.title,
          sub: row.slice(1, -1).join(' · ') || input.sub,
          badge: row[row.length - 1] ?? '',
        }));
        return {
          statusPill: isApproved ? 'Verified in Record' : input.pill,
          listTitle: input.title,
          items,
          selectedId: items[0]?.id ?? null,
          detail: {
            eyebrow: input.source,
            title: input.title,
            subtitle:
              input.agentNote ??
              `Keeping ${input.title} synced with ${input.source} while sibling agents continue work across other rooms.`,
            pairs: input.detailRows.map((row) => ({
              label: row[0] ?? 'Item',
              value: row.slice(1).join(' · '),
            })),
            actions: [
              ...(input.approvable && !isApproved
                ? [{ id: 'approve', label: 'Approve & Stamp Audit Log', tone: 'primary' as const }]
                : []),
              { id: 'done', label: 'Done', tone: 'outline' as const },
            ],
          },
          handlers: {
            onAction: (ev) => {
              if (ev.actionId === 'approve') onApprove(approvalKey);
              else if (ev.actionId === 'done') ctx.collapse();
            },
          },
          zeroLine: input.sentence,
        };
      },
    },
    viewOnly: input.viewOnly,
  };
}
