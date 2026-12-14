import React, { useEffect, useMemo, useState } from 'react';
import { CalendarClock } from 'lucide-react';
import { listDonorTasks, type DonorTaskRow } from '@api';
import { DONOR_WORKSPACE_TOKENS as T } from '../donorWorkspaceTokens';
import { buildDueFollowUps, TODAY_ROW_LIMIT } from './followUpModel';

/**
 * The donor follow-ups that are actually due, on Today, above the attention
 * worklist.
 *
 * RENDERS NOTHING WHEN NOTHING IS DUE. Today is already a busy surface: a Phil
 * summary band and three stewardship sections. An empty box here would cost
 * vertical space every day to say nothing, so this returns null while loading,
 * on error, and whenever the derived due list is empty. It appears only when it
 * has something to say.
 *
 * Each row states its own exact distance ("Overdue by 3 days", "Due today")
 * rather than a vague urgency word, and overdue rows are the only thing on the
 * strip that takes the danger hue.
 */
interface TodayFollowUpsProps {
  nonprofitId?: string;
}

const TodayFollowUps = ({ nonprofitId }: TodayFollowUpsProps) => {
  const [tasks, setTasks] = useState<DonorTaskRow[]>([]);

  useEffect(() => {
    let cancelled = false;
    if (!nonprofitId) {
      setTasks([]);
      return () => {
        cancelled = true;
      };
    }
    // `error` is destructured and acted on rather than dropped: this client
    // resolves rejections into `{ data, error }` and never throws, so ignoring
    // the field is how a failed read quietly becomes "nothing is due". A failed
    // read is not an empty worklist, so the rows are cleared and the strip
    // renders nothing at all rather than asserting the day is clear.
    listDonorTasks(nonprofitId).then(({ data, error }) => {
      if (cancelled) return;
      setTasks(error ? [] : data);
    });
    return () => {
      cancelled = true;
    };
  }, [nonprofitId]);

  const { rows, moreCount } = useMemo(() => buildDueFollowUps(tasks), [tasks]);

  if (rows.length === 0) return null;

  return (
    <section
      aria-label="Donor follow-ups due"
      style={{
        background: T.card,
        border: `1px solid ${T.borderSubtle}`,
        borderRadius: '14px',
        padding: '0.8rem 1.1rem',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.45rem',
          marginBottom: '0.3rem',
        }}
      >
        <CalendarClock size={15} color={T.accent} />
        <h3 style={{ margin: 0, fontSize: '0.85rem', fontWeight: 800, letterSpacing: '-0.2px' }}>
          Follow-ups due
        </h3>
      </div>

      <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        {rows.map((row) => (
          <li
            key={row.id}
            style={{
              display: 'flex',
              alignItems: 'baseline',
              gap: '0.5rem',
              padding: '0.28rem 0',
              borderTop: `1px solid ${T.borderSubtle}`,
              fontSize: '0.79rem',
            }}
          >
            <span style={{ fontWeight: 800, color: T.ink, flexShrink: 0 }}>{row.donorLabel}</span>
            <span
              style={{
                fontWeight: 600,
                color: T.muted,
                minWidth: 0,
                flex: 1,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {row.title}
            </span>
            <span
              style={{
                flexShrink: 0,
                fontSize: '0.72rem',
                fontWeight: 700,
                color: row.overdue ? T.danger : T.faint,
              }}
            >
              {row.due}
            </span>
          </li>
        ))}
      </ul>

      {moreCount > 0 && (
        <div
          style={{
            marginTop: '0.3rem',
            fontSize: '0.73rem',
            fontWeight: 700,
            color: T.faint,
          }}
        >
          +{moreCount} more due beyond the first {TODAY_ROW_LIMIT}
        </div>
      )}
    </section>
  );
};

export default TodayFollowUps;
