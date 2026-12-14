import React from 'react';
import type {
  PhilActivityBlock as PhilActivityBlockData,
  PhilActivityItem,
  PhilActivityRecordRef,
  PhilBlock,
  PhilCitation,
} from '@/types/philEnvelope';
import { dispatchDashboardTabNavigation } from '@lib/dashboardNavigation';
import { isValidNavigateTarget } from '../../lam/catalog/targets/navigation';
import { boundActivityBlockClient } from '../../runtime/assistant-session/boundActivityBlockClient';
import { PhilBlockCitations } from './PhilBlockCitations';
import { DOMAIN_ACCENT_HEX } from './philBlockAccent';
import styles from './philActivity.module.css';

/**
 * Activity block: what one teammate did over a window, as a timeline of rows
 * (time, verb, the record it touched, before and after values, a note). The
 * block is built from audit data by a tool, never written by the model, and
 * rendering it changes nothing.
 *
 * Parsed defensively: the block is re-bounded with the same rules the ingest
 * edge applies, so malformed rows are dropped and a block with no person or no
 * valid row renders nothing rather than crashing.
 *
 * A row's record opens through the dashboard navigate primitive, but only when
 * its address passes the closed navigate catalog (the same check citation
 * pills use). A record with no openable address renders as plain text.
 *
 * No `any`. No em dashes.
 */
export interface PhilActivityBlockProps {
  block: PhilBlock;
  onCitationActivate?: (citation: PhilCitation) => void;
  showCitations?: boolean;
  'data-testid'?: string;
}

/** Root tab and optional record deep link per audited entity type. */
const ENTITY_TABS: ReadonlyArray<readonly [ReadonlyArray<string>, string, string?]> = [
  [['grant_application', 'application'], 'grants', 'grants:'],
  [['program'], 'programs', 'programs:workspace:'],
  [['grant', 'opportunity', 'foundation', 'grant_budget', 'grant_section'], 'grants'],
  [['donor', 'donation', 'gift', 'donor_gift'], 'donors'],
  [['event', 'event_rsvp'], 'events'],
  [['transaction', 'expense', 'financial', 'fund', 'budget'], 'financials'],
  [['team_member', 'member', 'profile'], 'team:directory'],
];

function normalizeEntityType(entityType: string): string {
  return entityType
    .trim()
    .toLowerCase()
    .replace(/^nonprofit_/, '')
    .replace(/s$/, '');
}

/**
 * The dashboard address that opens a row's record, or null when none is
 * openable. Every candidate passes `isValidNavigateTarget`, so a hidden
 * workspace makes the link go inert with no edit here.
 */
export function activityRecordTarget(record: PhilActivityRecordRef | undefined): string | null {
  if (!record) return null;
  const type = normalizeEntityType(record.entityType);
  const entry = ENTITY_TABS.find(([types]) => types.includes(type));
  if (!entry) return null;
  const [, root, deepPrefix] = entry;
  const candidates = deepPrefix ? [`${deepPrefix}${record.entityId}`, root] : [root];
  return candidates.find((target) => isValidNavigateTarget(target)) ?? null;
}

function accentFor(workspace: string | undefined): string | undefined {
  if (!workspace) return undefined;
  const key = workspace.toLowerCase();
  return DOMAIN_ACCENT_HEX[key === 'finances' || key === 'finance' ? 'financials' : key];
}

function workspaceLabel(workspace: string): string {
  return workspace.charAt(0).toUpperCase() + workspace.slice(1).replace(/[_-]+/g, ' ');
}

function initialsFor(name: string, given: string | undefined): string {
  if (given) return given.toUpperCase();
  const letters = name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part.charAt(0))
    .join('');
  return (
    letters.length > 2 ? `${letters[0]}${letters[letters.length - 1]}` : letters
  ).toUpperCase();
}

const DAY_KEY = (iso: string) => new Date(iso).toDateString();

/** Time of day, plus the date when the rows span more than one day. */
export function formatActivityTime(iso: string, withDate: boolean): string {
  const at = new Date(iso);
  const time = at.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  if (!withDate) return time;
  return `${at.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}, ${time}`;
}

function RecordName({ item }: { item: PhilActivityItem }) {
  const target = activityRecordTarget(item.record);
  if (!target) return <span className={styles.object}>{item.object}</span>;
  const label = item.record?.label ?? item.object;
  return (
    <button
      type="button"
      className={styles.record}
      data-testid="phil-block-activity-record"
      data-nav-target={target}
      data-source-row-id={item.record?.sourceRowId}
      aria-label={`Open ${label}`}
      onClick={() => dispatchDashboardTabNavigation(target, `Open ${label}`)}
    >
      {item.object}
    </button>
  );
}

function ActivityRow({
  item,
  personName,
  withDate,
}: {
  item: PhilActivityItem;
  personName: string;
  withDate: boolean;
}) {
  const accent = accentFor(item.workspace);
  const meta = [
    item.workspace ? workspaceLabel(item.workspace) : null,
    item.by === 'phil' ? `Phil, for ${personName.split(/\s+/)[0]}` : null,
  ].filter((part): part is string => Boolean(part));
  return (
    <li className={styles.item} data-testid="phil-block-activity-item">
      <time className={styles.time} dateTime={item.at}>
        {formatActivityTime(item.at, withDate)}
      </time>
      <span className={styles.rail} aria-hidden>
        <span
          className={styles.dot}
          style={accent ? ({ '--activity-dot': accent } as React.CSSProperties) : undefined}
        />
        <span className={styles.line} />
      </span>
      <div className={styles.body}>
        <div>
          {item.verb} <RecordName item={item} />
        </div>
        {(item.changes ?? []).map((change, index) => (
          <span key={`${change.field}:${index}`} className={styles.change}>
            {change.field}: <span className={styles.before}>{change.before ?? 'empty'}</span>
            {' to '}
            <span className={styles.after}>{change.after ?? 'empty'}</span>
          </span>
        ))}
        {item.note ? <span className={styles.sub}>{item.note}</span> : null}
        {meta.length > 0 ? <span className={styles.sub}>{meta.join(' · ')}</span> : null}
      </div>
    </li>
  );
}

function readActivity(block: PhilBlock): PhilActivityBlockData | null {
  if ((block as { kind?: unknown } | null)?.kind !== 'activity') return null;
  return boundActivityBlockClient(block as PhilActivityBlockData);
}

export function PhilActivityBlock({
  block,
  onCitationActivate,
  showCitations = true,
  'data-testid': testId = 'phil-block-activity',
}: PhilActivityBlockProps) {
  const activity = readActivity(block);
  if (!activity) return null;
  const { person, span, footnote } = activity;
  // Oldest first, so the rows read as the morning happened.
  const items = [...activity.items].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const withDate = new Set(items.map((item) => DAY_KEY(item.at))).size > 1;
  const label = span ? `${person.name}, ${span.label}` : `${person.name}, recent activity`;

  return (
    <section
      className={styles.activity}
      aria-label={label}
      data-testid={testId}
      data-block-kind="activity"
    >
      <div className={styles.header}>
        <span className={styles.person}>
          <span className={styles.avatar} aria-hidden>
            {initialsFor(person.name, person.initials)}
          </span>
          <span>
            <strong className={styles.name}>{person.name}</strong>
            {person.role ? <span className={styles.sub}>{person.role}</span> : null}
          </span>
        </span>
        {span ? <span className={styles.span}>{span.label}</span> : null}
      </div>
      <ol className={styles.timeline}>
        {items.map((item, index) => (
          <ActivityRow
            key={`${item.at}:${index}`}
            item={item}
            personName={person.name}
            withDate={withDate}
          />
        ))}
      </ol>
      {footnote ? <div className={styles.footnote}>{footnote}</div> : null}
      {showCitations ? (
        <PhilBlockCitations
          citations={activity.citations}
          onCitationActivate={onCitationActivate}
        />
      ) : null}
    </section>
  );
}
