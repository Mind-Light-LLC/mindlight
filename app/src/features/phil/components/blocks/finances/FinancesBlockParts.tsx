import React from 'react';
import type { LucideIcon } from 'lucide-react';
import { ShieldCheck } from 'lucide-react';
import { GlassButton } from '@components/ui/glass';
import { PhilActionCard } from '../PhilActionCard';
import type { FinancesCitedTerm } from './financesBlockTypes';
import styles from './financesBlocks.module.css';

export interface FinancesBlockCardProps {
  icon: LucideIcon;
  title: string;
  /** Pushed to the trailing edge of the heading row. */
  trailing?: React.ReactNode;
  children: React.ReactNode;
  'data-testid'?: string;
}

/**
 * The card a Finances block sits in, drawn with Phil's own block tokens so it
 * reads like every other block in an answer: one heading row (icon tile,
 * title, an optional trailing note) and a body. `aria-label` is the title, so
 * the card is a named region.
 */
export function FinancesBlockCard({
  icon: Icon,
  title,
  trailing,
  children,
  'data-testid': testId,
}: FinancesBlockCardProps): React.ReactElement {
  return (
    <section aria-label={title} className={styles.card} data-testid={testId}>
      <header className={styles.heading}>
        <span className={styles.headingIcon} aria-hidden>
          <Icon size={14} />
        </span>
        <h3 className={styles.headingTitle}>{title}</h3>
        {trailing ? <span className={styles.headingTrailing}>{trailing}</span> : null}
      </header>
      <div className={styles.body}>{children}</div>
    </section>
  );
}

/**
 * Shared parts for the Finances blocks. Rendering executes nothing: every
 * control calls back out to the host, which routes the decision through the
 * governed approval path. Nothing here writes data.
 */

export interface FinancesActionButtonProps {
  label: string;
  onClick?: () => void;
  /** `primary` is the one accent action of a block; `secondary` is clear. */
  emphasis?: 'primary' | 'secondary';
  'data-testid'?: string;
}

/** An ordinary control. Absent a handler it renders disabled, never hidden. */
export function FinancesActionButton({
  label,
  onClick,
  emphasis = 'secondary',
  'data-testid': testId,
}: FinancesActionButtonProps): React.ReactElement {
  return (
    <GlassButton
      type="button"
      size="sm"
      tone={emphasis === 'primary' ? 'gold' : 'clear'}
      disabled={!onClick}
      onClick={onClick}
      data-testid={testId}
    >
      {label}
    </GlassButton>
  );
}

export interface ApprovalBarProps {
  /** The control's words, e.g. "Approve release". */
  label: string;
  /** What the approval does, in one sentence. */
  consequence: string;
  /** The record revision this approval binds to; `null` is unknown. */
  revision: number | null;
  onApprove?: () => void;
  children?: React.ReactNode;
  'data-testid'?: string;
}

/**
 * The approval band: Phil's action card in its staged state, inside the
 * Finances block it decides. Always rendered for an approval kind, so the
 * decision is never missing; disabled until the host wires a handler. It fires
 * only on an explicit click: no default focus, no submit, no effect. There is
 * no Edit step, because the approval binds to one record revision.
 */
export function ApprovalBar({
  label,
  consequence,
  revision,
  onApprove,
  children,
  'data-testid': testId = 'finances-approval',
}: ApprovalBarProps): React.ReactElement {
  const revisionText =
    revision === null ? 'Record revision unknown' : `Binds to record revision ${revision}`;
  return (
    <div className={styles.approval} role="group" aria-label="Needs your approval">
      <PhilActionCard
        state="staged"
        icon={ShieldCheck}
        title={consequence}
        detail={`${revisionText}.`}
        approveLabel={label}
        onApprove={onApprove}
        editable={false}
        data-testid={testId}
      >
        {children}
      </PhilActionCard>
    </div>
  );
}

/** A clause quoted from its source, with the source named beneath it. */
export function CitedClause({ term }: { term: FinancesCitedTerm }): React.ReactElement {
  const where = term.reference ? `${term.source}, ${term.reference}` : term.source;
  return (
    <blockquote className={styles.clause} data-testid="finances-cited-clause">
      &ldquo;{term.clause}&rdquo;
      <cite className={styles.clauseSource}>{where}</cite>
    </blockquote>
  );
}

/** A labelled figure: the label above, the value below. */
export function Figure({ label, value }: { label: string; value: string }): React.ReactElement {
  return (
    <div>
      <p className={styles.panelLabel}>{label}</p>
      <p className={styles.panelValue}>{value}</p>
    </div>
  );
}
