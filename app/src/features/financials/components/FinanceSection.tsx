import React from 'react';
import styles from './financeWorkspace.module.css';

export interface FinanceSectionProps {
  title: string;
  lead?: string;
  children: React.ReactNode;
  action?: React.ReactNode;
  headingLevel?: 2 | 3 | 4;
  headingId?: string;
  className?: string;
}

export function FinanceSection({
  title,
  lead,
  children,
  action,
  headingLevel = 3,
  headingId,
  className,
}: FinanceSectionProps): JSX.Element {
  const generatedId = React.useId();
  const resolvedHeadingId = headingId ?? `finance-section-${generatedId}`;
  const Heading = `h${headingLevel}` as 'h2' | 'h3' | 'h4';
  const classNames = [styles.section, className].filter(Boolean).join(' ');

  return (
    <section className={classNames} aria-labelledby={resolvedHeadingId}>
      <div className={styles.sectionHeadingRow}>
        <div className={styles.sectionCopy}>
          <Heading id={resolvedHeadingId} className={styles.sectionTitle}>
            {title}
          </Heading>
          {lead ? <p className={styles.sectionLead}>{lead}</p> : null}
        </div>
        {action !== undefined ? <div className={styles.sectionAction}>{action}</div> : null}
      </div>
      <div className={styles.sectionBody}>{children}</div>
    </section>
  );
}
