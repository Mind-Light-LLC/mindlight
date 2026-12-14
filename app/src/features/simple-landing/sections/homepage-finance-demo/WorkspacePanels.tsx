import React from 'react';
import { Check } from 'lucide-react';

import type { DemoIcon, PanelSpec, RowSpec } from './demoWorkspaceData';
import { monogram } from './demoData';
import styles from './panels.module.css';

const TONE = {
  green: styles.pillGreen,
  amber: styles.pillAmber,
  grey: styles.pillGrey,
} as const;

interface PanelHeadingProps {
  icon: DemoIcon;
  title: string;
  meta?: string;
}

function PanelHeading({ icon: Icon, title, meta }: PanelHeadingProps): JSX.Element {
  return (
    <div className={styles.cardHeading}>
      <span className={styles.cardIcon}>
        <Icon size={14} />
      </span>
      <h4>{title}</h4>
      {meta ? <span className={styles.cardMeta}>{meta}</span> : null}
    </div>
  );
}

interface RowProps {
  row: RowSpec;
  done: boolean;
  complete: (id: string) => void;
}

/** One ledger row: tile, name and pill, detail, amount, and the action if any. */
function Row({ row, done, complete }: RowProps): JSX.Element {
  const pill = done && row.action ? { label: row.action.done, tone: 'green' as const } : row.pill;
  return (
    <div className={styles.rowItem}>
      <span className={styles.rowTile}>{monogram(row.name)}</span>
      <div className={styles.rowMain}>
        <strong>
          {row.name}
          {pill ? <span className={`${styles.pill} ${TONE[pill.tone]}`}>{pill.label}</span> : null}
        </strong>
        <small>{row.detail}</small>
      </div>
      {row.amount ? <span className={styles.rowAmount}>{row.amount}</span> : null}
      {row.action ? (
        done ? (
          <span className={styles.approvedMark}>
            <Check size={14} /> {row.action.done}
          </span>
        ) : (
          <button
            type="button"
            className={styles.approveBtn}
            onClick={() => complete(row.id)}
            aria-label={`${row.action.label}: ${row.name}`}
          >
            {row.action.label}
          </button>
        )
      ) : null}
    </div>
  );
}

interface WorkspacePanelProps {
  spec: PanelSpec;
  icon: DemoIcon;
  completed: ReadonlySet<string>;
  complete: (id: string) => void;
}

/**
 * One card on the plate, rendered from its spec in the finance stencil's own
 * idiom: the ledger rows, the fund-style cards, or the figure rows. The three
 * non-finance workspaces are all drawn from these so the demo reads as one
 * product rather than four.
 */
export function WorkspacePanel({ spec, icon, completed, complete }: WorkspacePanelProps) {
  return (
    <article className={`${styles.card} ${styles.cardPad}`}>
      <PanelHeading icon={icon} title={spec.title} meta={spec.meta} />
      {spec.kind === 'rows' ? (
        <>
          <div className={styles.rowList}>
            {spec.rows.map((row) => (
              <Row key={row.id} row={row} done={completed.has(row.id)} complete={complete} />
            ))}
          </div>
          {spec.summary ? <p className={styles.flowSummary}>{spec.summary}</p> : null}
        </>
      ) : null}
      {spec.kind === 'stats' ? (
        <div className={`${styles.operateRows} ${styles.statRows}`}>
          {spec.stats.map(([label, value]) => (
            <div className={styles.operateRow} key={label}>
              <span>{label}</span>
              <span>{value}</span>
            </div>
          ))}
        </div>
      ) : null}
      {spec.kind === 'cards' ? (
        <div className={styles.fundGrid}>
          {spec.cards.map((card) => (
            <div className={styles.fundCard} key={card.name}>
              <h5>
                {card.name}
                <span className={`${styles.pill} ${styles.pillGrey}`}>{card.kind}</span>
              </h5>
              <p className={styles.fundAmount}>{card.figure}</p>
              <small>{card.note}</small>
              <div className={styles.fundBar}>
                <i style={{ width: `${card.share}%` }} />
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </article>
  );
}

interface WorkspaceBodyProps {
  panels: readonly PanelSpec[];
  icon: DemoIcon;
  completed: ReadonlySet<string>;
  complete: (id: string) => void;
}

/** The populated body of the active tab in Grants, Donors or Programs. */
export default function WorkspaceBody({
  panels,
  icon,
  completed,
  complete,
}: WorkspaceBodyProps): JSX.Element {
  return (
    <>
      {panels.map((spec) => (
        <WorkspacePanel
          key={spec.title}
          spec={spec}
          icon={icon}
          completed={completed}
          complete={complete}
        />
      ))}
    </>
  );
}
