import React from 'react';
import type { LucideIcon } from 'lucide-react';

import { accentGlass } from '@styles/accentGlass';
import { FINANCIAL_TAB_ACCENT } from '../theme/financialGlassTheme';
import styles from './financeCard.module.css';

/**
 * The card every Finance block sits in: glass surface, one heading row, a
 * body. Born as `OverviewCard` for Can we operate, Money flow and Needs you
 * (T374); renamed the same day when Spending adopted it (T375), so the
 * workspace has one card idiom instead of a card per author.
 *
 * The heading row is icon tile, title, an optional control right after the
 * title (the provenance trigger on Can we operate), and an optional trailing
 * note pushed to the far edge (a caption, or the Needs you count pill).
 *
 * `aria-label` is the title, so the card is a named region and a test or a
 * screen reader can find it by the words on it.
 */
export interface FinanceCardProps {
  icon: LucideIcon;
  title: string;
  /** Sits directly after the title, inline. */
  afterTitle?: React.ReactNode;
  /** Pushed to the trailing edge of the heading row. */
  trailing?: React.ReactNode;
  children: React.ReactNode;
  'data-testid'?: string;
}

const SURFACE = accentGlass(FINANCIAL_TAB_ACCENT, 'surface');

export default function FinanceCard({
  icon: Icon,
  title,
  afterTitle,
  trailing,
  children,
  'data-testid': testId,
}: FinanceCardProps): React.ReactElement {
  return (
    <section aria-label={title} className={styles.card} style={SURFACE} data-testid={testId}>
      <header className={styles.heading}>
        <span className={styles.headingIcon} aria-hidden>
          <Icon size={14} />
        </span>
        <h3 className={styles.headingTitle}>{title}</h3>
        {afterTitle ? <span className={styles.headingAfter}>{afterTitle}</span> : null}
        {trailing ? <span className={styles.headingTrailing}>{trailing}</span> : null}
      </header>
      <div className={styles.body}>{children}</div>
    </section>
  );
}
