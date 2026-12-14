import React from 'react';
import { ArrowUpRight, ChevronDown, ChevronRight, LayoutGrid, type LucideIcon } from 'lucide-react';
import type { PhilV3Card } from '@/types/philV3Envelope';
import type { TaskActionV1 } from '../../../lam';
import { accentForTab, WORKSPACE_NAV_PILLS } from '../../../shell/navigation';
import { PhilBlockCitations } from '../../blocks/PhilBlockCitations';
import { renderInlineText } from '../../phil-chat-messages/renderText';
import {
  DIGEST_PERIOD_PILL,
  digestWindowLabel,
  type ActivityDigestView,
  type DigestBadgeTone,
  type DigestPeriodId,
  type DigestPeriodView,
  type DigestQuietWorkspace,
  type DigestRow,
} from './activityDigestCardModel';
import styles from './PhilActivityDigestCard.module.css';

/**
 * Activity digest card (thread 4, "What happened this week"): one row per
 * workspace with what changed, the numbers that matter, who did it and a
 * badge; Today, This week and This month pills switch in place between the
 * windows the data already carries. Quiet workspaces sit collapsed under the
 * rows. An empty window reads as a calm "Nothing changed", never as an error.
 *
 * Governance: rendering executes nothing. A row's headline opens its record by
 * handing the row's validated `navigate` step to `onNavigate`, the host's
 * `runNavigateOnly`, which re-checks the closed catalog and the workspace's
 * allowed tabs. Without that handler the headline is plain text.
 *
 * The badge tone is carried by its words ("Needs you"), not by color alone.
 * No `any`. No em dashes.
 */
export interface PhilActivityDigestCardProps {
  card: PhilV3Card;
  view: ActivityDigestView;
  onNavigate?: (action: TaskActionV1, card: PhilV3Card) => void | Promise<void>;
}

const BADGE_CLASS: Record<DigestBadgeTone, string> = {
  needs_you: styles.badgeNeedsYou,
  info: styles.badgeInfo,
  done: styles.badgeDone,
};

interface WorkspaceLook {
  label: string;
  icon: LucideIcon;
  style: React.CSSProperties;
}

function workspaceLook(workspace: string, fallbackLabel?: string | null): WorkspaceLook {
  const pill = WORKSPACE_NAV_PILLS.find((entry) => entry.id === workspace);
  const label =
    pill?.label ??
    fallbackLabel ??
    workspace.replace(/[-_]+/g, ' ').replace(/^\w/, (first) => first.toUpperCase());
  // The accent is a value from the one workspace accent map, handed to the
  // stylesheet as a custom property so every color rule stays in the module.
  const style = { '--digest-accent': accentForTab(workspace) } as React.CSSProperties;
  return { label, icon: pill?.icon ?? LayoutGrid, style };
}

function asOfLabel(iso: string | null): string | null {
  if (!iso) return null;
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return null;
  const day = at.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const time = at.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return `As of ${day}, ${time}`;
}

function DigestRowItem(p: { row: DigestRow; onOpen?: (row: DigestRow) => void }) {
  const { row } = p;
  const look = workspaceLook(row.workspace);
  const Icon = look.icon;
  const canOpen = Boolean(row.open && p.onOpen);
  return (
    <li
      className={styles.row}
      style={look.style}
      data-testid="phil-digest-row"
      data-workspace={row.workspace}
    >
      <span className={styles.tile} title={look.label}>
        <Icon size={14} aria-hidden="true" />
        <span className="sr-only">{look.label}: </span>
      </span>
      <div className={styles.rowBody}>
        <div className={styles.rowTop}>
          <p className={styles.headline}>
            {canOpen ? (
              <button
                type="button"
                className={styles.open}
                data-testid="phil-digest-row-open"
                data-nav-target={row.open?.target}
                onClick={() => p.onOpen?.(row)}
              >
                <span>{row.headline}</span>
                <ArrowUpRight size={13} aria-hidden="true" />
              </button>
            ) : (
              row.headline
            )}
          </p>
          {row.badge ? (
            <span
              className={`${styles.badge} ${BADGE_CLASS[row.badge.tone]}`}
              data-testid="phil-digest-badge"
              data-tone={row.badge.tone}
            >
              {row.badge.label}
            </span>
          ) : null}
        </div>
        {row.detail ? <p className={styles.detail}>{renderInlineText(row.detail)}</p> : null}
        {row.by ? (
          <p className={styles.by} data-testid="phil-digest-by">
            {row.by}
          </p>
        ) : null}
      </div>
    </li>
  );
}

function QuietWorkspaces({ items }: { items: DigestQuietWorkspace[] }) {
  const [open, setOpen] = React.useState(false);
  const listId = React.useId();
  const Chevron = open ? ChevronDown : ChevronRight;
  const noun = items.length === 1 ? 'workspace' : 'workspaces';
  return (
    <div className={styles.quiet} data-testid="phil-digest-quiet">
      <button
        type="button"
        className={styles.quietToggle}
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((prev) => !prev)}
      >
        <Chevron size={14} aria-hidden="true" />
        {items.length} quiet {noun}
      </button>
      {open ? (
        <ul id={listId} className={styles.quietList} aria-label="Quiet workspaces">
          {items.map((item) => {
            const look = workspaceLook(item.workspace, item.label);
            return (
              <li key={item.workspace} className={styles.quietItem} style={look.style}>
                <span className={styles.quietDot} aria-hidden="true" />
                {item.label ?? look.label}
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}

function PeriodPills(p: {
  periods: DigestPeriodView[];
  selected: DigestPeriodId;
  onSelect: (id: DigestPeriodId) => void;
}) {
  if (p.periods.length < 2) return null;
  return (
    <div className={styles.pills} role="group" aria-label="Time window">
      {p.periods.map((period) => (
        <button
          key={period.id}
          type="button"
          className={styles.pill}
          aria-pressed={period.id === p.selected}
          data-testid={`phil-digest-pill-${period.id}`}
          onClick={() => p.onSelect(period.id)}
        >
          {DIGEST_PERIOD_PILL[period.id]}
        </button>
      ))}
    </div>
  );
}

export function PhilActivityDigestCard({ card, view, onNavigate }: PhilActivityDigestCardProps) {
  const [selected, setSelected] = React.useState<DigestPeriodId>(view.initial);
  const period = view.periods.find((entry) => entry.id === selected) ?? view.periods[0];
  if (!period) return null;
  const windowLabel = digestWindowLabel(period);
  const asOf = asOfLabel(period.asOf);
  const onOpen = onNavigate
    ? (row: DigestRow) => {
        if (row.open) void onNavigate(row.open.action, card);
      }
    : undefined;

  return (
    <article
      className={styles.card}
      data-testid="phil-activity-digest-card"
      data-card-kind={card.kind}
      data-card-id={card.id}
      data-period={period.id}
    >
      <header className={styles.header}>
        <div>
          <h3 className={styles.title}>{card.title}</h3>
          {windowLabel ? (
            <p className={styles.window} data-testid="phil-digest-window">
              {windowLabel}
            </p>
          ) : null}
        </div>
        <PeriodPills periods={view.periods} selected={period.id} onSelect={setSelected} />
      </header>

      {period.rows.length > 0 ? (
        <ul className={styles.rows} aria-label="What changed, by workspace">
          {period.rows.map((row) => (
            <DigestRowItem key={row.key} row={row} onOpen={onOpen} />
          ))}
        </ul>
      ) : (
        <div className={styles.empty} data-testid="phil-digest-empty">
          <p className={styles.emptyTitle}>Nothing changed</p>
          <p className={styles.emptyText}>
            {windowLabel
              ? `${windowLabel}, every workspace was quiet.`
              : 'Every workspace was quiet in this window.'}
          </p>
        </div>
      )}

      {period.quiet.length > 0 && period.rows.length > 0 ? (
        <QuietWorkspaces key={period.id} items={period.quiet} />
      ) : null}

      {asOf ? (
        <p className={styles.asOf} data-testid="phil-digest-as-of">
          {asOf}
        </p>
      ) : null}

      <PhilBlockCitations citations={card.citations} data-testid="phil-v3-card-citations" />
    </article>
  );
}
