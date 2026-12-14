import React from 'react';
import styles from './financeWorkspace.module.css';

export interface FinanceWorkspaceHeaderProps {
  title: string;
  job: string;
  statusSummary?: React.ReactNode;
  primaryAction?: React.ReactNode;
  philAction?: React.ReactNode;
  headingId?: string;
}

export function FinanceWorkspaceHeader({
  title,
  job,
  statusSummary,
  primaryAction,
  philAction,
  headingId,
}: FinanceWorkspaceHeaderProps): JSX.Element {
  const generatedId = React.useId();
  const resolvedHeadingId = headingId ?? `finance-workspace-${generatedId}`;
  const hasActions = philAction !== undefined || primaryAction !== undefined;

  return (
    <header className={styles.workspaceHeader} aria-labelledby={resolvedHeadingId}>
      <div className={styles.workspaceHeaderMain}>
        <div className={styles.workspaceHeaderCopy}>
          <h2 id={resolvedHeadingId} className={styles.workspaceTitle}>
            {title}
          </h2>
          <p className={styles.workspaceJob}>{job}</p>
        </div>
        {statusSummary !== undefined ? (
          <section className={styles.workspaceStatus} aria-label="Workspace status">
            {statusSummary}
          </section>
        ) : null}
      </div>
      {hasActions ? (
        <nav className={styles.workspaceActions} aria-label="Page actions">
          {philAction}
          {primaryAction}
        </nav>
      ) : null}
    </header>
  );
}
