import React from 'react';
import {
  Building2,
  CalendarClock,
  CreditCard,
  Database,
  Landmark,
  Mail,
  Package,
  PenLine,
  Plus,
  Ticket,
  TrendingUp,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

import {
  dispatchDashboardSettingsNavigation,
  dispatchDashboardTabNavigation,
} from '@lib/dashboardNavigation';

import FinanceCard from '../../../components/FinanceCard';
import cardStyles from '../../../components/financeCard.module.css';
import { FINANCIAL_TAB_ACCENT } from '../../../theme/financialGlassTheme';
import styles from '../moneyIn.module.css';
import IncomeChannelCard from './IncomeChannelCard';
import {
  totalPending,
  totalRecorded,
  type IncomeChannel,
  type IncomeChannelId,
} from './incomeChannelModel';
import type { RecordIncomeKind } from './recordIncomePayload';

/**
 * The Money In spine: where this organization's money comes in from.
 *
 * This replaced a centered "No donations yet" notice that was the ENTIRE tab
 * whenever `donations` was empty. Two things were wrong with that, and only one
 * of them was the washed-out ink. The other is that most nonprofit money does
 * not arrive as a card charge: a DAF grant, a transferred stock lot, a pallet
 * of donated food and a mailed check are all ordinary income, none of them
 * produce a `donations` row on their own, and the tab told an organization
 * living on exactly those that it had received nothing.
 *
 * So the board renders in BOTH states. Every channel is present whether or not
 * it holds money, each one says honestly which of the two it is, and each one
 * carries a door: connect the rail, open the workspace that owns it, or record
 * the gift by hand.
 */

export interface IncomeChannelBoardProps {
  channels: IncomeChannel[];
  onRecord: (kind: RecordIncomeKind) => void;
  /** Rendered under the totals when a read failed, so absence is never sold as zero. */
  readFailed?: boolean;
}

const ICONS: Record<IncomeChannelId, LucideIcon> = {
  online: CreditCard,
  platform: Database,
  grants: Landmark,
  daf: Building2,
  securities: TrendingUp,
  in_kind: Package,
  pledged: CalendarClock,
  events: Ticket,
  mail: Mail,
  other: PenLine,
};

const money = (value: number): string => `$${Math.round(value).toLocaleString()}`;

const IncomeChannelBoard = ({
  channels,
  onRecord,
  readFailed = false,
}: IncomeChannelBoardProps) => {
  // A permanently blank "recorded by hand" card is a to-do list, not an answer,
  // so the catch-all appears only once something has actually landed in it.
  const visible = channels.filter(
    (channel) =>
      channel.id !== 'other' || channel.amount !== null || channel.pendingAmount !== null,
  );

  const recorded = totalRecorded(channels);
  const pending = totalPending(channels);

  const door = (channel: IncomeChannel): { label: string; onClick: () => void } | null => {
    switch (channel.id) {
      case 'online':
        return channel.amount !== null
          ? null
          : {
              label: 'Set up online giving',
              onClick: () => dispatchDashboardSettingsNavigation('giving', 'Set up online giving'),
            };
      case 'platform':
        return {
          label: channel.amount === null ? 'Connect your donor platform' : 'Manage connections',
          onClick: () =>
            dispatchDashboardSettingsNavigation('integrations', 'Connect your donor platform'),
        };
      case 'grants':
        return { label: 'Open Grants', onClick: () => dispatchDashboardTabNavigation('grants') };
      case 'pledged':
        return { label: 'Open pledges', onClick: () => dispatchDashboardTabNavigation('donors') };
      case 'events':
        return { label: 'Open Events', onClick: () => dispatchDashboardTabNavigation('events') };
      case 'daf':
        return { label: 'Record a DAF grant', onClick: () => onRecord('daf') };
      case 'securities':
        return { label: 'Record a stock gift', onClick: () => onRecord('securities') };
      case 'in_kind':
        return { label: 'Record an in-kind gift', onClick: () => onRecord('in_kind') };
      case 'mail':
        return { label: 'Record a check', onClick: () => onRecord('mail') };
      default:
        return null;
    }
  };

  const summary =
    recorded === null
      ? 'Every way money reaches you, in one place. Connect a rail, or record a gift that arrived off one.'
      : `${money(recorded)} received across ${
          channels.filter((channel) => channel.amount !== null).length
        } channels${pending !== null ? `, and ${money(pending)} in flight` : ''}.`;

  return (
    <FinanceCard
      icon={Landmark}
      title="Where money comes in"
      trailing={
        <button
          type="button"
          onClick={() => onRecord('mail')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.4rem',
            padding: '0.5rem 0.95rem',
            borderRadius: 999,
            border: `1px solid ${FINANCIAL_TAB_ACCENT}`,
            background: FINANCIAL_TAB_ACCENT,
            color: 'var(--ml-color-accent-gold-ink, #fdfaf2)',
            fontSize: '0.78rem',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          <Plus size={15} aria-hidden="true" />
          Record a gift
        </button>
      }
      data-testid="income-channels"
    >
      <p className={cardStyles.utility}>{summary}</p>
      {readFailed && (
        <p role="alert" className={cardStyles.utility}>
          At least one source could not be loaded, so a channel may read lower than it is. This is a
          read failure, not an empty channel.
        </p>
      )}

      <div className={styles.channelGrid}>
        {visible.map((channel) => {
          const target = door(channel);
          return (
            <IncomeChannelCard
              key={channel.id}
              channel={channel}
              icon={ICONS[channel.id]}
              doorLabel={target?.label ?? null}
              onDoor={target?.onClick}
            />
          );
        })}
      </div>
    </FinanceCard>
  );
};

export default IncomeChannelBoard;
