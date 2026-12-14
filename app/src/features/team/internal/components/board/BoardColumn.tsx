import React from 'react';
import { SquareKanban } from 'lucide-react';
import { Card } from '@components/ui/Card';
import { accentGlass } from '@styles/accentGlass';
import { borders, colors, radius, typography } from '@styles/tokens';
import { BoardCard } from './BoardCard';
import {
  BOARD_FILTERS,
  BOARD_STAGES,
  type BoardCard as BoardCardModel,
  type BoardFilter,
  type BoardStage,
} from './boardModel';

const STAGE_ORDER: readonly BoardStage[] = ['open', 'waiting', 'in_progress', 'done'];
const STAGE_LABELS: Record<BoardStage, string> = {
  open: 'Proposed by Phil',
  waiting: 'Waiting for approval',
  in_progress: 'Doing',
  done: 'Done',
};
export const ORDERED_BOARD_STAGES = STAGE_ORDER.map((id) => ({
  id,
  label: STAGE_LABELS[id] || BOARD_STAGES.find((s) => s.id === id)?.label || id,
}));

export interface BoardHeaderCardProps {
  accent: string;
  filter: BoardFilter;
  onMyDesk: number;
  onFilterChange: (f: BoardFilter) => void;
  onShowRouting: () => void;
}

export function BoardHeaderCard(props: BoardHeaderCardProps): JSX.Element {
  const { accent, filter, onMyDesk, onFilterChange, onShowRouting } = props;
  return (
    <Card padding="lg" style={accentGlass(accent, 'surface')}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          gap: '1rem',
          flexWrap: 'wrap',
        }}
      >
        <div>
          <h3
            style={{
              fontFamily: typography.serif,
              fontSize: '1.25rem',
              fontWeight: 800,
              margin: 0,
              color: colors.textPrimary,
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
            }}
          >
            <SquareKanban size={18} color={accent} aria-hidden />
            Board
          </h3>
          <p
            style={{
              fontSize: '0.82rem',
              color: colors.textSecondary,
              margin: '0.35rem 0 0',
              maxWidth: '62ch',
            }}
          >
            Every task, Phil-staged proposal, and outbound message awaiting sign-off, by stage. Only
            Waiting for approval is gated: a card waits on the person its route names, then on any
            approver once the window passes.{' '}
            <button
              type="button"
              onClick={onShowRouting}
              data-testid="board-show-routing"
              style={{
                background: 'none',
                border: 'none',
                padding: 0,
                color: accent,
                fontWeight: 700,
                cursor: 'pointer',
                fontSize: 'inherit',
              }}
            >
              Change the route
            </button>
          </p>
        </div>
        <div
          role="group"
          aria-label="Show"
          style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}
        >
          {BOARD_FILTERS.map((f) => {
            const active = f.id === filter;
            const count = f.id === 'waiting_on_me' ? onMyDesk : null;
            return (
              <button
                key={f.id}
                type="button"
                data-testid={`board-filter-${f.id}`}
                aria-pressed={active}
                onClick={() => onFilterChange(f.id)}
                style={{
                  padding: '0.4rem 0.8rem',
                  borderRadius: radius.pill,
                  border: active ? `1px solid ${accent}` : borders.light,
                  background: active ? accent : 'transparent',
                  color: active ? colors.white : colors.textPrimary,
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {f.label}
                {count !== null && count > 0 ? ` (${count})` : ''}
              </button>
            );
          })}
        </div>
      </div>
    </Card>
  );
}

export interface BoardApprovalRuleBannerProps {
  accent: string;
  outboundEnabled: boolean;
  showOutboundLog: boolean;
  onToggleOutboundLog: () => void;
}

export function BoardApprovalRuleBanner(props: BoardApprovalRuleBannerProps): JSX.Element {
  const { accent, outboundEnabled, showOutboundLog, onToggleOutboundLog } = props;
  return (
    <div
      data-testid="board-approval-rule"
      style={{
        padding: '0.85rem 1.1rem',
        borderRadius: radius.lg,
        border: `1px solid ${accent}`,
        background: colors.offWhite,
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: '0.75rem',
        flexWrap: 'wrap',
        fontFamily: typography.family,
      }}
    >
      <div>
        <strong style={{ fontSize: '0.84rem', color: colors.textPrimary }}>
          Phil moves a card only when a named approver says yes
        </strong>
        <div style={{ fontSize: '0.76rem', color: colors.textSecondary, marginTop: '0.15rem' }}>
          In the workspace, or by replying to the text. Outbound mail waits here too.
        </div>
      </div>
      {outboundEnabled && (
        <button
          type="button"
          data-testid="board-toggle-outbound-log"
          onClick={onToggleOutboundLog}
          style={{
            padding: '0.35rem 0.75rem',
            borderRadius: radius.pill,
            border: borders.light,
            background: 'transparent',
            color: colors.textPrimary,
            fontSize: '0.75rem',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          {showOutboundLog ? 'Hide outbound log' : 'Outbound log & enquiries'}
        </button>
      )}
    </div>
  );
}

export interface BoardColumnProps {
  stage: BoardStage;
  label: string;
  cards: BoardCardModel[];
  busyCardId: string | null;
  accent: string;
  onMove: (card: BoardCardModel, to: BoardStage) => void;
  onApprove: (card: BoardCardModel) => void;
  onSendBack: (card: BoardCardModel) => void;
  onInspect?: (card: BoardCardModel) => void;
  onShowRouting?: () => void;
  extraCards?: React.ReactNode;
  extraCount?: number;
}

const EMPTY_COPY: Record<BoardStage, string> = {
  open: 'Nothing proposed yet.',
  in_progress: 'Nothing in progress.',
  waiting: 'Nothing waits on a decision.',
  done: 'Nothing finished yet.',
};

export function BoardColumn(props: BoardColumnProps): JSX.Element {
  const {
    stage,
    label,
    cards,
    busyCardId,
    accent,
    onMove,
    onApprove,
    onSendBack,
    onInspect,
    onShowRouting,
    extraCards,
    extraCount = 0,
  } = props;
  const gated = stage === 'waiting';
  const totalCount = cards.length + extraCount;
  return (
    <section
      data-testid={`board-column-${stage}`}
      aria-label={label}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '0.6rem',
        minWidth: 0,
        padding: '0.75rem',
        borderRadius: radius.lg,
        background: colors.offWhite,
        border: gated ? `1px solid ${accent}` : borders.subtle,
        fontFamily: typography.family,
      }}
    >
      <header
        style={{
          display: 'flex',
          alignItems: 'baseline',
          justifyContent: 'space-between',
          gap: '0.5rem',
        }}
      >
        <h4
          style={{
            margin: 0,
            fontSize: '0.8rem',
            fontWeight: 800,
            letterSpacing: '0.04em',
            textTransform: 'uppercase',
            color: gated ? accent : colors.textSecondary,
          }}
        >
          {label}
        </h4>
        <span
          data-testid={`board-column-count-${stage}`}
          style={{ fontSize: '0.74rem', fontWeight: 700, color: colors.textSecondary }}
        >
          {totalCount}
        </span>
      </header>
      {gated ? (
        <p style={{ margin: 0, fontSize: '0.72rem', color: colors.textSecondary }}>
          Gated by the route: a card waits on the person Routing names.
        </p>
      ) : null}
      {totalCount === 0 ? (
        <p
          style={{
            margin: 0,
            padding: '0.75rem 0.25rem',
            fontSize: '0.78rem',
            color: colors.textSecondary,
          }}
        >
          {EMPTY_COPY[stage]}
        </p>
      ) : (
        <>
          {cards.map((card) => (
            <BoardCard
              key={card.id}
              card={card}
              busy={busyCardId === card.id}
              accent={accent}
              onMove={onMove}
              onApprove={onApprove}
              onSendBack={onSendBack}
              onInspect={onInspect}
              onShowRouting={onShowRouting}
            />
          ))}
          {extraCards}
        </>
      )}
    </section>
  );
}
