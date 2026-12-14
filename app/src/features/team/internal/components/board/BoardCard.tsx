import React from 'react';
import { Bot, Clock, User } from 'lucide-react';
import { borders, colors, radius, tint, typography } from '@styles/tokens';
import { shortDate, type BoardCard as BoardCardModel, type BoardStage } from './boardModel';

export interface BoardCardProps {
  card: BoardCardModel;
  busy: boolean;
  accent: string;
  onMove: (card: BoardCardModel, to: BoardStage) => void;
  onApprove: (card: BoardCardModel) => void;
  onSendBack: (card: BoardCardModel) => void;
  onInspect?: (card: BoardCardModel) => void;
  onShowRouting?: () => void;
}

const chipStyle = (tone: 'neutral' | 'warm'): React.CSSProperties => ({
  display: 'inline-flex',
  alignItems: 'center',
  gap: '0.25rem',
  padding: '0.1rem 0.45rem',
  borderRadius: radius.pill,
  fontSize: '0.68rem',
  fontWeight: 700,
  letterSpacing: '0.02em',
  background: tone === 'warm' ? tint(colors.warning, 0.16) : colors.vellum,
  color: tone === 'warm' ? colors.warningDark : colors.textSecondary,
});

const buttonStyle = (
  kind: 'primary' | 'quiet',
  accent: string,
  disabled: boolean,
): React.CSSProperties => ({
  padding: '0.35rem 0.7rem',
  borderRadius: radius.base,
  border: kind === 'primary' ? 'none' : borders.light,
  background: kind === 'primary' ? accent : 'transparent',
  color: kind === 'primary' ? colors.white : colors.textPrimary,
  fontSize: '0.74rem',
  fontWeight: 700,
  cursor: disabled ? 'not-allowed' : 'pointer',
  opacity: disabled ? 0.55 : 1,
});

/** The line under a waiting card: who it waits on, and for how long. */
function WaitingLine({ card }: { card: BoardCardModel }): JSX.Element | null {
  const w = card.waitingOn;
  if (!w) return null;
  let text: string;
  if (w.kind === 'named') {
    text = w.until
      ? `Waits on ${w.name} until ${shortDate(w.until)}, then any approver.`
      : `Waits on ${w.name}.`;
  } else if (w.kind === 'escalated') {
    text = `${w.name} did not decide by ${shortDate(w.since)}. Any approver may now.`;
  } else {
    text = 'Not routed. Any approver may decide.';
  }
  return (
    <p
      data-testid="board-card-waiting"
      style={{
        margin: 0,
        fontSize: '0.74rem',
        color: w.kind === 'escalated' ? colors.warningDark : colors.textSecondary,
        display: 'flex',
        alignItems: 'flex-start',
        gap: '0.3rem',
        lineHeight: 1.35,
      }}
    >
      <Clock size={12} aria-hidden style={{ flex: 'none', marginTop: 2 }} />
      <span>{text}</span>
    </p>
  );
}

export function BoardCard({
  card,
  busy,
  accent,
  onMove,
  onApprove,
  onSendBack,
  onInspect,
  onShowRouting,
}: BoardCardProps): JSX.Element {
  const decision = card.decision;
  const mayDecide = Boolean(decision?.allowed) && !busy;
  const isPhil = card.kind === 'work_item';
  return (
    <article
      data-testid={`board-card-${card.kind}`}
      data-card-id={card.id}
      style={{
        border: borders.light,
        borderRadius: radius.lg,
        background: colors.white,
        padding: '0.75rem 0.85rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.5rem',
        fontFamily: typography.family,
      }}
    >
      <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', alignItems: 'center' }}>
        <span style={chipStyle('neutral')}>
          {isPhil ? <Bot size={11} aria-hidden /> : <User size={11} aria-hidden />}
          {isPhil ? 'Staged by Phil' : 'Task'}
        </span>
        {card.capability ? <span style={chipStyle('neutral')}>{card.capability}</span> : null}
        {card.outcome === 'sent_back' ? <span style={chipStyle('warm')}>Sent back</span> : null}
        {card.outcome === 'cancelled' ? <span style={chipStyle('warm')}>Cancelled</span> : null}
        {card.priority === 'high' ? <span style={chipStyle('warm')}>High</span> : null}
      </div>

      <h4
        style={{
          margin: 0,
          fontSize: '0.9rem',
          fontWeight: 700,
          color: colors.textPrimary,
          lineHeight: 1.3,
        }}
      >
        {isPhil && onInspect ? (
          <button
            type="button"
            data-testid="board-card-title-inspect"
            onClick={() => onInspect(card)}
            style={{
              background: 'none',
              border: 'none',
              padding: 0,
              margin: 0,
              font: 'inherit',
              color: 'inherit',
              textAlign: 'left',
              cursor: 'pointer',
            }}
          >
            {card.title}
          </button>
        ) : (
          card.title
        )}
      </h4>
      {card.detail ? (
        <p
          style={{
            margin: 0,
            fontSize: '0.78rem',
            color: colors.textSecondary,
            lineHeight: 1.4,
            display: '-webkit-box',
            WebkitLineClamp: 3,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
          }}
        >
          {card.detail}
        </p>
      ) : null}

      {card.personName || card.dueDate ? (
        <div
          style={{
            display: 'flex',
            gap: '0.6rem',
            flexWrap: 'wrap',
            fontSize: '0.72rem',
            color: colors.textSecondary,
          }}
        >
          {card.personName ? <span>{card.personName}</span> : null}
          {card.dueDate ? <span>Due {card.dueDate}</span> : null}
        </div>
      ) : null}

      <WaitingLine card={card} />

      {card.stage === 'waiting' && isPhil ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              data-testid="board-approve"
              disabled={!mayDecide}
              onClick={() => onApprove(card)}
              style={buttonStyle('primary', accent, !mayDecide)}
            >
              Approve
            </button>
            <button
              type="button"
              data-testid="board-send-back"
              disabled={!mayDecide}
              onClick={() => onSendBack(card)}
              style={buttonStyle('quiet', accent, !mayDecide)}
            >
              Send back
            </button>
            <button
              type="button"
              data-testid="board-inspect"
              onClick={() => onInspect?.(card)}
              style={buttonStyle('quiet', accent, false)}
            >
              Review details
            </button>
          </div>
          {decision &&
          decision.allowed === false &&
          decision.why === 'named_elsewhere' &&
          onShowRouting ? (
            <div
              data-testid="board-named-elsewhere"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.4rem',
                flexWrap: 'wrap',
                fontSize: '0.72rem',
                color: colors.textSecondary,
              }}
            >
              <span>{decision.reason}</span>
              <button
                type="button"
                data-testid="board-card-change-route"
                onClick={onShowRouting}
                style={{
                  background: 'none',
                  border: 'none',
                  padding: 0,
                  color: accent,
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Change route
              </button>
            </div>
          ) : null}
          {decision && decision.allowed === false && decision.why === 'below_floor' ? (
            <p
              data-testid="board-decision-reason"
              style={{ margin: 0, fontSize: '0.72rem', color: colors.textSecondary }}
            >
              {decision.reason}
            </p>
          ) : null}
          {decision?.allowed && decision.outOfRoute ? (
            <p style={{ margin: 0, fontSize: '0.72rem', color: colors.warningDark }}>
              Deciding here records that it was out of route.
            </p>
          ) : null}
        </div>
      ) : isPhil ? (
        <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            data-testid="board-inspect"
            onClick={() => onInspect?.(card)}
            style={buttonStyle('quiet', accent, false)}
          >
            Review details
          </button>
        </div>
      ) : null}

      {card.moves.length > 0 ? (
        <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
          {card.moves.map((move) => (
            <button
              key={move.to}
              type="button"
              data-testid={`board-move-${move.to}`}
              disabled={busy}
              onClick={() => onMove(card, move.to)}
              style={buttonStyle(move.to === 'open' ? 'quiet' : 'primary', accent, busy)}
            >
              {move.label}
            </button>
          ))}
        </div>
      ) : null}
    </article>
  );
}
