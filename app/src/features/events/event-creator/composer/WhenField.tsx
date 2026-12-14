/**
 * When the event happens: a date, a start time, an end time.
 *
 * WHAT CHANGED AND WHY. This used to be two rows of preset chips, relative dates
 * like "This weekend" and named windows like "Evening 6pm to 9pm". Presets are
 * good when the answer is genuinely one of a few, and an event date is not: a
 * real gala is on a specific Saturday at a specific hour that somebody has
 * already agreed with a venue. The chips made you guess which preset happened to
 * mean your date, then correct it, which is slower than just picking it.
 *
 * So: pick a date, pick a time. The end time still fills itself in from the
 * start (three hours later) the first time a start is chosen, because a duration
 * is the one part people genuinely do not want to think about, and it stays
 * editable.
 */
import React from 'react';

import DatePicker from '@components/ui/DatePicker';
import TimePicker from '@components/ui/TimePicker';
import { EVENT_WORKSPACE_TOKENS as T } from '../../theme/workspaceTokens';

import { Section } from './ComposerPrimitives';

export interface WhenFieldProps {
  eventDate: string;
  startTime: string;
  endTime: string;
  onUpdate: (field: string, value: unknown) => void;
}

/** Long-form date, e.g. "Saturday, August 2". Empty when unset. */
function describeDate(value: string): string {
  if (!value) return '';
  // Parse as local midnight: `new Date('2026-08-02')` is UTC and renders as the
  // previous day west of Greenwich.
  const [y, m, d] = value.split('-').map(Number);
  if (!y || !m || !d) return '';
  return new Date(y, m - 1, d).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });
}

/** Local YYYY-MM-DD for today. Never toISOString, which shifts across UTC. */
function todayLocal(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Three hours after `hhmm`, clamped so a late start cannot roll past midnight. */
function defaultEnd(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  if (!Number.isFinite(h)) return '';
  const end = Math.min(h + 3, 23);
  return `${String(end).padStart(2, '0')}:${String(m || 0).padStart(2, '0')}`;
}

const fieldLabel: React.CSSProperties = {
  fontSize: '0.7rem',
  fontWeight: 600,
  color: T.muted,
  marginBottom: '0.25rem',
  display: 'block',
};

export function WhenField({ eventDate, startTime, endTime, onUpdate }: WhenFieldProps) {
  const readable = describeDate(eventDate);

  return (
    <Section label="When" hint={readable || undefined}>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(9rem, 1fr))',
          gap: '0.6rem',
        }}
      >
        <div>
          <span style={fieldLabel}>Date</span>
          <DatePicker
            value={eventDate}
            onChange={(v: string) => onUpdate('event_date', v)}
            aria-label="Event date"
            // An event cannot be scheduled into the past, and the picker can say
            // so before the save does.
            minDate={todayLocal()}
          />
        </div>

        <div>
          <span style={fieldLabel}>Starts</span>
          <TimePicker
            value={startTime}
            onChange={(v: string) => {
              onUpdate('start_time', v);
              // Fill the end only when it is empty, so an edited end is never
              // overwritten by a later change of start.
              if (v && !endTime) onUpdate('end_time', defaultEnd(v));
            }}
            aria-label="Start time"
          />
        </div>

        <div>
          <span style={fieldLabel}>Ends</span>
          <TimePicker
            value={endTime}
            onChange={(v: string) => onUpdate('end_time', v)}
            aria-label="End time"
          />
        </div>
      </div>
    </Section>
  );
}
