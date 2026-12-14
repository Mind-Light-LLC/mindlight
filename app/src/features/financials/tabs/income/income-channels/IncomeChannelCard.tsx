import React from 'react';
import type { LucideIcon } from 'lucide-react';
import { ArrowRight } from 'lucide-react';

import { FINANCIAL_TAB_ACCENT } from '../../../theme/financialGlassTheme';
import type { IncomeChannel } from './incomeChannelModel';

/**
 * One inflow channel on the Money In board.
 *
 * The card has three jobs and the third is the one that is easy to get wrong:
 * name the channel, say what is in it, and never claim a number it does not
 * have. `amount === null` renders a sentence, not `$0`, because an
 * organization that has recorded nothing and one that measured zero are
 * different facts and the second is a much worse thing to tell someone.
 */

export interface IncomeChannelCardProps {
  channel: IncomeChannel;
  icon: LucideIcon;
  /** Null when this channel has no door worth offering. */
  doorLabel?: string | null;
  onDoor?: () => void;
}

/**
 * Whole dollars. Cents belong in the donation feed, where one gift is the
 * subject; on a channel card they made one tile read `$750.00` beside a
 * neighbour reading `$18,000` and the pair stopped scanning as a set.
 */
const money = (value: number): string => `$${Math.round(value).toLocaleString()}`;

const countLabel = (channel: IncomeChannel): string => {
  const noun =
    channel.id === 'grants'
      ? 'award'
      : channel.id === 'events'
        ? 'entry'
        : channel.id === 'pledged'
          ? 'pledge'
          : 'gift';
  const plural = channel.count === 1 ? noun : `${noun}s`;
  return `${channel.count} ${plural}`;
};

const IncomeChannelCard = ({ channel, icon: Icon, doorLabel, onDoor }: IncomeChannelCardProps) => {
  // A promised channel is measured entirely in money that has not arrived, so
  // its pending figure IS the headline. Reading `amount` for it produced a card
  // saying "Nothing promised yet" directly above "$60,000 promised".
  const headline = channel.isPromised ? channel.pendingAmount : channel.amount;
  const isEmpty = headline === null;
  const headingId = `income-channel-${channel.id}`;

  return (
    <div
      className="card"
      aria-labelledby={headingId}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '0.6rem',
        padding: '1.15rem 1.15rem 1rem',
        // A channel with nothing in it is drawn as an open slot rather than a
        // filled one, which is the workspace's existing empty-well idiom. The
        // border is named outright rather than left to `.card`: a hairline at
        // 8% alpha does not read as a dash on near-white paper, so the empty
        // and filled states were indistinguishable.
        border: isEmpty
          ? '1px dashed var(--ml-color-border-strong, rgba(26,26,23,0.14))'
          : '1px solid var(--ml-color-border-subtle, rgba(26,26,23,0.08))',
        background: isEmpty ? 'transparent' : undefined,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
        <span
          aria-hidden="true"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 34,
            height: 34,
            borderRadius: 11,
            flexShrink: 0,
            background: `${FINANCIAL_TAB_ACCENT}1a`,
            color: FINANCIAL_TAB_ACCENT,
          }}
        >
          <Icon size={17} />
        </span>
        <h4 id={headingId} className="text-sm font-bold text-primary m-0" style={{ minWidth: 0 }}>
          {channel.label}
        </h4>
        {channel.state === 'connected' && (
          <span
            style={{
              marginLeft: 'auto',
              fontSize: '0.6rem',
              fontWeight: 800,
              letterSpacing: '0.06em',
              textTransform: 'uppercase',
              padding: '0.15rem 0.45rem',
              borderRadius: 999,
              background: `${FINANCIAL_TAB_ACCENT}14`,
              color: FINANCIAL_TAB_ACCENT,
            }}
          >
            Connected
          </span>
        )}
      </div>

      <div>
        {isEmpty ? (
          <div className="text-sm text-secondary" style={{ fontWeight: 600 }}>
            {channel.isPromised ? 'Nothing promised yet' : 'Nothing recorded yet'}
          </div>
        ) : (
          <div
            style={{ display: 'flex', alignItems: 'baseline', gap: '0.45rem', flexWrap: 'wrap' }}
          >
            <span
              className="text-primary"
              style={{ fontSize: '1.35rem', fontWeight: 800, letterSpacing: '-0.02em' }}
            >
              {money(headline as number)}
            </span>
            <span className="text-sm text-secondary">
              {channel.isPromised
                ? `promised${channel.count > 0 ? ` across ${countLabel(channel)}` : ''}`
                : channel.count > 0
                  ? countLabel(channel)
                  : ''}
            </span>
          </div>
        )}
        {channel.pendingAmount !== null && !channel.isPromised && (
          <div className="text-sm text-secondary" style={{ marginTop: '0.15rem' }}>
            {money(channel.pendingAmount)} in flight
          </div>
        )}
      </div>

      <p className="text-sm text-secondary m-0" style={{ lineHeight: 1.5, flex: 1 }}>
        {channel.blurb}
      </p>

      {doorLabel && onDoor && (
        <button
          type="button"
          onClick={onDoor}
          style={{
            alignSelf: 'flex-start',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.3rem',
            marginTop: '0.1rem',
            padding: 0,
            border: 'none',
            background: 'transparent',
            fontSize: '0.8rem',
            fontWeight: 700,
            color: FINANCIAL_TAB_ACCENT,
            cursor: 'pointer',
          }}
        >
          {doorLabel}
          <ArrowRight size={13} aria-hidden="true" />
        </button>
      )}
    </div>
  );
};

export default IncomeChannelCard;
