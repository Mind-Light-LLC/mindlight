import React from 'react';

import styles from './philDock.module.css';

export interface StagedItem {
  id: string;
  title: string;
  detail: string;
  /** Accessible name of the approve button, e.g. "Approve Smart & Final match". */
  approveLabel: string;
}

interface PhilDockProps {
  philOpen: boolean;
  togglePhil: () => void;
  /** What Phil has staged in the open workspace and is waiting on a person for. */
  items: readonly StagedItem[];
  approve: (id: string) => void;
  /** One sentence on what approval does here, and what it never does. */
  lead: string;
  /** The line for a workspace with nothing staged. */
  emptyLead: string;
}

/**
 * The Phil capsule at the bottom of the plate and the staged-approvals panel it
 * opens. It reads the same state as the workspace body, so approving here
 * changes the same row there, and the capsule's own line follows the count.
 * Approval files or queues; it never moves money and never sends on its own,
 * and the panel says so.
 */
export default function PhilDock({
  philOpen,
  togglePhil,
  items,
  approve,
  lead,
  emptyLead,
}: PhilDockProps): JSX.Element {
  const remaining = items.length;
  return (
    <>
      {philOpen ? (
        <div className={styles.philPanel} role="status">
          <header>
            {remaining > 0 ? `Phil staged ${remaining} approvals` : 'Phil is caught up'}
          </header>
          {remaining > 0 ? (
            <>
              <p>{lead}</p>
              <ul>
                {items.map((item) => (
                  <li key={item.id}>
                    <span>
                      {item.title}
                      <small>{item.detail}</small>
                    </span>
                    <button
                      type="button"
                      className={styles.approveBtn}
                      onClick={() => approve(item.id)}
                      aria-label={item.approveLabel}
                    >
                      Approve
                    </button>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p>{emptyLead}</p>
          )}
          <p className={styles.philNote}>
            No money moves until Christina approves it. Every staged action stays editable and
            reversible.
          </p>
        </div>
      ) : null}
      <button className={styles.phil} type="button" aria-expanded={philOpen} onClick={togglePhil}>
        Phil
        <small>{remaining > 0 ? `${remaining} waiting for your approval` : 'All caught up'}</small>
      </button>
    </>
  );
}
