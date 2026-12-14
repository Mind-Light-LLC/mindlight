import React from 'react';
import { ArrowUpRight, HeartHandshake, Landmark, ReceiptText, ShieldCheck } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

import { SurfaceState } from '@components/ui/SurfaceState';
import FinanceCard from '../FinanceCard';
import type { NeedsYouDoor, NeedsYouItem, NeedsYouModel } from './needsYouModel';
import cardStyles from '../financeCard.module.css';
import styles from './overview.module.css';

/**
 * The doors beside the money flow: what needs a person, each one a button
 * into the workplace where it gets done. This is the card the homepage demo
 * draws in the same position; here the counts are real.
 *
 * States, per DR-006: a failed read says the counts are unknown and never
 * renders as an empty list (a broken transaction read would otherwise say
 * "nothing needs you", which is the most expensive wrong sentence on the
 * page); zero items is the one honest empty line; anything else is the list.
 */
export interface NeedsYouCardProps {
  model: NeedsYouModel;
  onOpen: (door: NeedsYouDoor) => void;
  /** A transaction or gift read failed, so the counts are unknown. */
  readFailed?: boolean;
  accent?: string;
}

const ICON: Record<NeedsYouItem['key'], LucideIcon> = {
  balances: Landmark,
  coding: ReceiptText,
  thanks: HeartHandshake,
};

export default function NeedsYouCard({
  model,
  onOpen,
  readFailed = false,
  accent,
}: NeedsYouCardProps): React.ReactElement {
  const pill =
    !readFailed && model.openCount > 0 ? (
      <span className={cardStyles.countPill}>{model.openCount} open</span>
    ) : undefined;

  return (
    <FinanceCard icon={ShieldCheck} title="Needs you" trailing={pill} data-testid="needs-you-card">
      {readFailed ? (
        /* Not a second alert: the money flow card beside this one already
           raises the failure with its retry, and two alerts for one broken
           read is the clutter this card exists to remove. A note that says the
           counts are unknown is still visibly not "nothing needs you". */
        <p role="note" className={styles.summary} data-testid="needs-you-unavailable">
          Counts are unavailable until the money flow reads come back.
        </p>
      ) : model.items.length === 0 ? (
        <SurfaceState
          state="empty"
          title="Nothing needs you"
          description="Coding, thank-yous and balances show up here as they come due."
          accent={accent}
          data-testid="needs-you-empty"
        />
      ) : (
        <div className={styles.needsList} data-testid="needs-you-list">
          {model.items.map((item) => {
            const Icon = ICON[item.key];
            return (
              <button
                key={item.key}
                type="button"
                className={styles.needsBtn}
                onClick={() => onOpen(item.door)}
              >
                <Icon size={16} className={styles.needsIcon} aria-hidden />
                <span className={styles.needsText}>
                  <strong>{item.title}</strong>
                  <small>{item.detail}</small>
                </span>
                <ArrowUpRight size={15} className={styles.needsGo} aria-hidden />
              </button>
            );
          })}
        </div>
      )}
    </FinanceCard>
  );
}
