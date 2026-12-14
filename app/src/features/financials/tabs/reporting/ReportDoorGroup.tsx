import type { ReactNode } from 'react';
import cardStyles from '../../components/financeCard.module.css';

/**
 * One audience's group of report doors on Finance > Reporting > Prepare
 * (T404): a heading naming who the reports are for, one sentence on what
 * the group holds, then the door cards. The tab uses it three times (the
 * board, donors, the IRS and auditors) so the six doors read as three
 * questions rather than one long column.
 */
export interface ReportDoorGroupProps {
  /** Who the reports in this group are for, as the heading. */
  heading: string;
  /** One sentence on what the group prepares. */
  lead: string;
  /** Stable id for the section's aria-labelledby and its test hook. */
  id: string;
  children: ReactNode;
}

export default function ReportDoorGroup({ heading, lead, id, children }: ReportDoorGroupProps) {
  const headingId = `report-door-group-${id}`;
  return (
    <section
      aria-labelledby={headingId}
      data-testid={`report-door-group-${id}`}
      className={cardStyles.stack}
    >
      <header>
        <h3
          id={headingId}
          style={{
            margin: 0,
            fontSize: '1.05rem',
            fontWeight: 600,
            letterSpacing: '-0.01em',
            color: 'var(--ml-color-text-primary, #1a1a1a)',
          }}
        >
          {heading}
        </h3>
        <p
          style={{
            margin: '0.2rem 0 0',
            fontSize: '0.85rem',
            color: 'var(--ml-color-text-muted, #666)',
            maxWidth: 640,
          }}
        >
          {lead}
        </p>
      </header>
      {children}
    </section>
  );
}
