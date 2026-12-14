import { useState } from 'react';
import { FaChevronRight, FaRocket } from 'react-icons/fa';
import { IconMap } from '../constants';
import CapabilityMedia from './CapabilityMedia';
import StatusBadge from './StatusBadge';
import styles from './gallery.module.css';
import type { GuideCapability } from './types';

/**
 * One use case. The card carries the four things a reader needs before deciding
 * to open it: which tab it lives on, whether it is live, what it does, and the
 * name of the screen it happens on. The screen name is in the footer rather
 * than the dialog alone because "where do I click" is the question the old
 * gallery answered only after a click.
 */

interface CapabilityCardProps {
  capability: GuideCapability;
  tabLabel: string;
  onOpen: () => void;
}

export default function CapabilityCard({ capability, tabLabel, onOpen }: CapabilityCardProps) {
  const [active, setActive] = useState(false);
  const Icon = IconMap[capability.icon as keyof typeof IconMap] || FaRocket;

  return (
    <button
      type="button"
      className={styles.card}
      onClick={onOpen}
      onMouseEnter={() => setActive(true)}
      onMouseLeave={() => setActive(false)}
      onFocus={() => setActive(true)}
      onBlur={() => setActive(false)}
      aria-label={`${capability.title}. ${tabLabel}. Open the walkthrough.`}
    >
      <CapabilityMedia
        media={capability.media}
        window={capability.window}
        variant="card"
        active={active}
      />

      <span className={styles.cardBody}>
        <span className={styles.cardTopLine}>
          <span className={styles.cardTab}>
            <Icon size={13} aria-hidden="true" />
            {tabLabel}
          </span>
          <StatusBadge status={capability.status} />
        </span>

        <span className={styles.cardTitle}>{capability.title}</span>
        <span className={styles.cardSummary}>{capability.summary}</span>

        <span className={styles.cardFoot}>
          <span className={styles.cardWindow}>{capability.window}</span>
          <span className={styles.cardArrow} aria-hidden="true">
            <FaChevronRight size={11} />
          </span>
        </span>
      </span>
    </button>
  );
}
