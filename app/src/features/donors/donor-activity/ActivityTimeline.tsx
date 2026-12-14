import React, { useMemo, useState } from 'react';
import { DONOR_WORKSPACE_TOKENS as T, ON_ACCENT } from '../donorWorkspaceTokens';
import { DONORS_ACCENT } from '../donorsAccent';
import ActivityGlyph from './ActivityGlyph';
import {
  activityCounts,
  filterActivity,
  type ActivityEntry,
  type ActivityFilter,
} from './donorActivityModel';

/**
 * ONE stream for the donor record: gifts, notes, calls, meetings, letters and
 * follow-ups read top to bottom in a single list.
 *
 * It replaced the gift-only "Giving history" panel rather than sitting beside
 * it. Two timelines on one screen is the shape that made a reader merge them in
 * their head, and the merge is exactly what the pure model already does.
 *
 * DENSITY. Every row is a glyph, one bold line, one muted line, and a
 * right-aligned date. No cards, no per-row actions, no expansion: the record is
 * for reading, and the two things you can do to it live above and below it.
 */

const CHIPS: { id: ActivityFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'gifts', label: 'Gifts' },
  { id: 'notes', label: 'Notes' },
  { id: 'tasks', label: 'Tasks' },
];

const shortDate = (iso: string): string => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
};

const Row = ({ entry }: { entry: ActivityEntry }) => (
  <li
    style={{
      display: 'flex',
      alignItems: 'flex-start',
      gap: '0.6rem',
      padding: '0.5rem 0',
      borderTop: `1px solid ${T.borderSubtle}`,
    }}
  >
    <ActivityGlyph kind={entry.kind} />
    <div style={{ minWidth: 0, flex: 1 }}>
      <div
        style={{
          fontSize: '0.85rem',
          fontWeight: 800,
          color: entry.kind === 'gift' ? T.success : T.ink,
          overflowWrap: 'anywhere',
        }}
      >
        {entry.title}
      </div>
      {entry.detail && (
        <div
          style={{
            fontSize: '0.76rem',
            fontWeight: 600,
            color: T.muted,
            marginTop: '0.1rem',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
          }}
        >
          {entry.detail}
        </div>
      )}
    </div>
    <time
      dateTime={entry.at}
      style={{
        flexShrink: 0,
        fontSize: '0.72rem',
        fontWeight: 700,
        color: T.faint,
        paddingTop: '0.15rem',
      }}
    >
      {shortDate(entry.at)}
    </time>
  </li>
);

interface ActivityTimelineProps {
  entries: ActivityEntry[];
  /** True while the interaction and follow-up reads are still in flight. */
  loading?: boolean;
  /** Rendered above the stream: the collapsed "Log a note" affordance. */
  action?: React.ReactNode;
}

const ActivityTimeline = ({ entries, loading = false, action }: ActivityTimelineProps) => {
  const [filter, setFilter] = useState<ActivityFilter>('all');
  const counts = useMemo(() => activityCounts(entries), [entries]);
  const visible = useMemo(() => filterActivity(entries, filter), [entries, filter]);

  const hasGiftsOnly = counts.all > 0 && counts.notes === 0 && counts.tasks === 0;

  return (
    <section
      style={{
        background: T.card,
        border: `1px solid ${T.borderSubtle}`,
        borderRadius: '16px',
        padding: '1.1rem 1.25rem',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
          flexWrap: 'wrap',
          marginBottom: '0.5rem',
        }}
      >
        <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 900, letterSpacing: '-0.3px' }}>
          Activity
        </h3>
        <div style={{ flex: 1 }} />
        {CHIPS.map((chip) => {
          const active = filter === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              onClick={() => setFilter(chip.id)}
              aria-pressed={active}
              style={{
                padding: '0.15rem 0.55rem',
                borderRadius: '999px',
                fontSize: '0.7rem',
                fontWeight: 700,
                cursor: 'pointer',
                color: active ? ON_ACCENT : T.muted,
                background: active ? DONORS_ACCENT : 'transparent',
                border: `1px solid ${active ? DONORS_ACCENT : T.borderSubtle}`,
              }}
            >
              {chip.label} {counts[chip.id]}
            </button>
          );
        })}
      </div>

      {action && <div style={{ marginBottom: '0.5rem' }}>{action}</div>}

      {visible.length === 0 ? (
        <p style={{ margin: '0.4rem 0 0', fontSize: '0.82rem', fontWeight: 600, color: T.muted }}>
          {loading
            ? 'Loading activity...'
            : counts.all === 0
              ? 'Nothing recorded for this donor yet.'
              : 'Nothing in this view.'}
        </p>
      ) : (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
          {visible.map((entry) => (
            <Row key={entry.id} entry={entry} />
          ))}
        </ul>
      )}

      {/* Honest, quiet, and only once: a gift is a gift, never a logged touch,
          so a donor with gifts and no notes is invited to add the first one
          rather than shown a stream that pretends the gifts were contact. */}
      {!loading && hasGiftsOnly && filter !== 'tasks' && (
        <p style={{ margin: '0.6rem 0 0', fontSize: '0.76rem', fontWeight: 600, color: T.faint }}>
          Gifts only so far. Log a note the next time you speak with them.
        </p>
      )}
    </section>
  );
};

export default ActivityTimeline;
