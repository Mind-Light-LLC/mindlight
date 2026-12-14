import type { CSSProperties } from 'react';
import {
  BarChart3,
  BatteryMedium,
  CircleDashed,
  Filter,
  GanttChart,
  Gauge,
  LayoutGrid,
  LineChart,
  PieChart,
  Sparkles,
  Table2,
  type LucideIcon,
} from 'lucide-react';
import Checkbox from '@components/ui/Checkbox';
import { SurfaceState } from '@components/ui/SurfaceState';
import type { WidgetViewMark } from '@lib/widgetDescriptorV1';
import v8Styles from '../v8Rail.module.css';
import type { EditableCard, GenesisCannotShow, GenesisCardSpec } from './genesisTypes';
import {
  GENESIS_COPY,
  GENESIS_MARK_LABELS,
  cannotShowActionAria,
  genesisSourceLabel,
  legacyStarterHead,
  starterCardsCount,
  starterCardsHead,
} from './genesisCopy';
import { SourceTag, type SourceTagIcon } from './SourceTag';
import styles from './genesisTable.module.css';

export interface StarterCardListProps {
  workspaceName: string;
  previewVars: CSSProperties;
  loading: boolean;
  hasProposal: boolean;
  cards: readonly EditableCard[];
  cannotShow: readonly GenesisCannotShow[];
  legacyStarterTitles: readonly string[];
  customListsEnabled: boolean;
  onToggleCard: (key: string, checked: boolean) => void;
  onCreateList: (topic: string) => void;
}

const MARK_ICONS: Readonly<Record<WidgetViewMark, LucideIcon>> = {
  funnel: Filter,
  meters: Gauge,
  table: Table2,
  sankey: BarChart3,
  bars: BarChart3,
  area: LineChart,
  rings: PieChart,
  battery: BatteryMedium,
  gantt: GanttChart,
};

function cardSpecIcon(spec: GenesisCardSpec): LucideIcon {
  if (spec.kind === 'registry') return LayoutGrid;
  return MARK_ICONS[spec.mark] ?? LayoutGrid;
}

function cardSpecLabel(spec: GenesisCardSpec): string {
  if (spec.kind === 'registry') return GENESIS_COPY.starters.registryLabel;
  return GENESIS_MARK_LABELS[spec.mark];
}

function sourceIconKind(card: EditableCard): SourceTagIcon {
  if (card.source.kind === 'record') return 'record';
  if (card.source.kind === 'sheet') return 'sheet';
  return 'list';
}

export function StarterCardList({
  workspaceName,
  previewVars,
  loading,
  hasProposal,
  cards,
  cannotShow,
  legacyStarterTitles,
  customListsEnabled,
  onToggleCard,
  onCreateList,
}: StarterCardListProps) {
  if (loading) {
    return (
      <div className={v8Styles.nwshStarterBox} style={previewVars} data-testid="grid-new-starters">
        <SurfaceState
          state="loading"
          shape="rows"
          lines={3}
          label={GENESIS_COPY.status.proposing}
        />
      </div>
    );
  }

  if (!hasProposal) {
    return (
      <div className={v8Styles.nwshStarterBox} style={previewVars} data-testid="grid-new-starters">
        <div className={v8Styles.nwshStarterHead}>
          <Sparkles size={12} aria-hidden="true" />
          <span>{legacyStarterHead(workspaceName)}</span>
        </div>
        <div className={v8Styles.nwshStarterChips}>
          {legacyStarterTitles.map((title) => (
            <span key={title} className={v8Styles.nwshStarterChip}>
              {title}
            </span>
          ))}
        </div>
      </div>
    );
  }

  const readyCount = cards.filter((c) => c.checked).length;
  const needListCount = cannotShow.length;

  return (
    <div className={v8Styles.nwshStarterBox} style={previewVars} data-testid="grid-new-starters">
      <div className={styles.starterHeadRow}>
        <div className={v8Styles.nwshStarterHead}>
          <Sparkles size={12} aria-hidden="true" />
          <span>{starterCardsHead(workspaceName)}</span>
        </div>
        <span className={styles.starterCount} data-testid="genesis-starters-count">
          {starterCardsCount(readyCount, needListCount)}
        </span>
      </div>

      <div className={styles.starterRows}>
        {cards.map((card) => {
          const TileIcon = cardSpecIcon(card.spec);
          const reasonId = `genesis-card-reason-${card.key}`;
          return (
            <label
              key={card.key}
              className={styles.starterRow}
              title={card.reason}
              aria-describedby={reasonId}
              data-testid={`genesis-card-${card.key}`}
            >
              <Checkbox
                size={14}
                checked={card.checked}
                color="var(--v8r-accent-deep, var(--v8r-ink))"
                aria-label={card.title}
                onChange={(e) => onToggleCard(card.key, e.target.checked)}
              />
              <span className={styles.starterTile} aria-hidden="true">
                <TileIcon size={12} />
              </span>
              <span className={styles.starterText}>
                <span className={styles.starterTitle}>{card.title}</span>
                <span className={styles.starterKind}>{cardSpecLabel(card.spec)}</span>
              </span>
              <SourceTag label={genesisSourceLabel(card.source)} icon={sourceIconKind(card)} />
              <span id={reasonId} className={styles.srOnly}>
                {card.reason}
              </span>
            </label>
          );
        })}

        {cannotShow.map((item) => (
          <div
            key={item.topic}
            className={styles.cannotShowRow}
            title={item.detail}
            data-testid={`genesis-cannot-show-${item.topic}`}
          >
            <span className={styles.cannotShowIcon} aria-hidden="true">
              <CircleDashed size={12} />
            </span>
            <span className={styles.cannotShowText}>
              <strong>{item.topic}:</strong> {GENESIS_COPY.starters.cannotShowSuffix}
            </span>
            <button
              type="button"
              className={styles.cannotShowBtn}
              aria-label={cannotShowActionAria(item.topic)}
              disabled={!customListsEnabled}
              title={
                customListsEnabled ? item.detail : GENESIS_COPY.starters.cannotShowDisabledTitle
              }
              onClick={() => onCreateList(item.topic)}
            >
              {GENESIS_COPY.starters.cannotShowAction}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
