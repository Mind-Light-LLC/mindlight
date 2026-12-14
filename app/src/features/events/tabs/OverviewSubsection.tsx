import React, { useMemo } from 'react';
import { typography } from '@styles/tokens';
import { EventCard, type EventTicketSummary } from '../EventComponents';
import { EVENT_WORKSPACE_TOKENS as T } from '../theme/workspaceTokens';
import {
  formatEventDateParts,
  formatNextEventEyebrow,
  getEventRsvpsForEvent,
  resolveEventLocationLabel,
} from '../utils/eventDisplayUtils';
import {
  buildMonthGridCells,
  EVENTS_UI as S,
  formatMonthLong,
  formatMonthShort,
  getCalendarCategoryTone,
  MONDAY_FIRST_WEEKDAYS_SHORT,
  type OrganizationCalendarInput,
  parseCalendarDateParts,
  resolveInitialCalendarMonth,
  useOrganizationCalendar,
} from './calendar/calendarModel';

/**
 * The Overview is a preview, not the list (D1.4c). Every upcoming event is
 * shown (the hero, then the rest as cards, soonest first); past events stop at
 * the newest six, the count of what is hidden is stated, and the door to the
 * full run is the Calendar. Card grids have no columns, so no sort header.
 */
const PAST_EVENTS_PREVIEW = 6;
const AFTER_EVENT_COPY =
  'After the event: Phil thanks every guest, logs gifts to Finances, and adds first-time guests to Donors, each after your approval.';

export interface OverviewSubsectionProps extends OrganizationCalendarInput {
  tickets?: EventTicketSummary[];
  volunteers?: Array<{ event_id?: string | null }>;
  onSelectEvent?: (eventId: string) => void;
  onCreateEvent?: () => void;
  onGoToCalendar?: () => void;
}

export const OverviewSubsection = ({
  events = [],
  rsvps = [],
  tickets = [],
  volunteers = [],
  nonprofitId = null,
  grantApplications,
  grantMilestones,
  fiscalPeriods,
  recurringExpenses,
  vendorInvoices,
  onSelectEvent,
  onCreateEvent,
  onGoToCalendar,
}: OverviewSubsectionProps) => {
  const upcomingEvents = events
    .filter((e) => new Date(e.event_date) >= new Date())
    .sort((a, b) => Number(new Date(a.event_date)) - Number(new Date(b.event_date)));
  const pastEvents = events
    .filter((e) => new Date(e.event_date) < new Date())
    .sort((a, b) => Number(new Date(b.event_date)) - Number(new Date(a.event_date)));

  const featuredEvent = upcomingEvents[0] ?? null;
  const remainingUpcoming = featuredEvent ? upcomingEvents.slice(1) : [];
  const hiddenPast = Math.max(0, pastEvents.length - PAST_EVENTS_PREVIEW);

  const { entries: calendarEntries } = useOrganizationCalendar({
    nonprofitId,
    events,
    rsvps,
    grantApplications,
    grantMilestones,
    fiscalPeriods,
    recurringExpenses,
    vendorInvoices,
  });

  const displayMonth = useMemo(() => resolveInitialCalendarMonth(events), [events]);
  const [calYear, calMonth] = [displayMonth.getFullYear(), displayMonth.getMonth()];
  const calMonthName = formatMonthLong(calMonth);
  const calCells = useMemo(
    () => buildMonthGridCells(calYear, calMonth, calendarEntries),
    [calYear, calMonth, calendarEntries],
  );
  const monthEntries = useMemo(
    () => calendarEntries.filter((e) => e.year === calYear && e.month === calMonth),
    [calendarEntries, calYear, calMonth],
  );

  const eyebrow = formatNextEventEyebrow(featuredEvent?.event_date ?? null);
  const eventRsvps = featuredEvent ? getEventRsvpsForEvent(featuredEvent.id, rsvps) : [];
  const pendingRsvps = featuredEvent
    ? rsvps.filter(
        (r) =>
          r.event_id === featuredEvent.id && (r.status === 'pending' || r.status === 'invited'),
      )
    : [];
  const eventTickets = featuredEvent ? tickets.filter((t) => t.event_id === featuredEvent.id) : [];
  const ticketRevenue = eventTickets.reduce(
    (sum, t) => sum + (Number.parseFloat(String(t.total_charged ?? 0)) || 0),
    0,
  );
  const dateParts = parseCalendarDateParts(featuredEvent?.event_date);
  const maxCap =
    featuredEvent &&
    typeof featuredEvent.max_capacity === 'number' &&
    featuredEvent.max_capacity > 0
      ? featuredEvent.max_capacity
      : null;
  const rawGoal = featuredEvent?.event_metadata?.feature_data?.fundraiser_goal;
  const goal = rawGoal != null && Number(rawGoal) > 0 ? Number(rawGoal) : null;
  const linkedVols = featuredEvent
    ? volunteers.filter((v) => v?.event_id === featuredEvent.id).length
    : 0;
  const unanswered =
    pendingRsvps.length > 0
      ? pendingRsvps.length
      : maxCap && maxCap > eventRsvps.length
        ? maxCap - eventRsvps.length
        : 0;

  const rsvpDenom = maxCap ? `of ${maxCap}` : 'confirmed';
  const tktPrimary =
    goal || ticketRevenue > 0 ? `$${ticketRevenue.toLocaleString()}` : String(eventTickets.length);
  const tktDenom = goal
    ? `of $${goal.toLocaleString()} goal`
    : maxCap
      ? `of ${maxCap} seats`
      : `${eventTickets.length} sold`;
  const volDenom = linkedVols > 0 ? 'shifts assigned' : 'no shifts linked';
  const metrics = featuredEvent
    ? [
        { label: 'RSVPs', primary: String(eventRsvps.length), denom: rsvpDenom },
        { label: 'Tickets', primary: tktPrimary, denom: tktDenom },
        { label: 'Volunteers', primary: String(linkedVols), denom: volDenom },
      ]
    : [];

  return (
    <div>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1.3fr 1fr',
          gap: 16,
          alignItems: 'start',
          marginBottom: '2rem',
        }}
      >
        <section aria-label="Next event" style={S.card}>
          <div style={S.between}>
            <span style={S.accentEyebrow}>{eyebrow}</span>
            {onCreateEvent ? (
              <button type="button" onClick={onCreateEvent} style={S.btn}>
                Add an event
              </button>
            ) : null}
          </div>

          {featuredEvent ? (
            <>
              <div style={S.row16}>
                <div style={S.dateBadge}>
                  <span style={{ fontSize: 10, fontWeight: typography.bold }}>
                    {dateParts ? formatMonthShort(dateParts.month) : 'DATE'}
                  </span>
                  <span
                    style={{
                      fontFamily: typography.serif,
                      fontSize: 22,
                      fontWeight: typography.semibold,
                      lineHeight: 1,
                    }}
                  >
                    {dateParts?.day ?? '?'}
                  </span>
                </div>
                <div style={{ flex: 1, minWidth: 180 }}>
                  <h2 style={S.h2}>{featuredEvent.title}</h2>
                  <div style={{ fontSize: 13, color: T.muted, marginTop: 2 }}>
                    {formatEventDateParts(featuredEvent.event_date).time} ·{' '}
                    {resolveEventLocationLabel(featuredEvent)} ·{' '}
                    {maxCap ? `${maxCap} seats` : 'Open capacity'}
                  </div>
                </div>
                {onSelectEvent ? (
                  <button
                    type="button"
                    onClick={() => onSelectEvent(featuredEvent.id)}
                    style={S.btn}
                  >
                    Open event
                  </button>
                ) : null}
              </div>

              <div style={S.metricsGrid}>
                {metrics.map((m) => (
                  <div key={m.label}>
                    <div style={{ fontSize: 11.5, color: T.muted }}>{m.label}</div>
                    <div style={S.metricVal}>
                      {m.primary} <span style={S.metricSub}>{m.denom}</span>
                    </div>
                  </div>
                ))}
              </div>

              <div style={{ fontSize: 13, color: T.ink, lineHeight: 1.45 }}>
                {unanswered > 0
                  ? `${unanswered} ${unanswered === 1 ? 'guest has' : 'guests have'} not answered. No reminder is saved for them.`
                  : 'No unanswered guests are on this event. No reminder is saved.'}
              </div>
            </>
          ) : (
            <div style={{ padding: '6px 0' }}>
              <h2 style={S.h2}>No upcoming events scheduled</h2>
              <p style={{ margin: '6px 0 0', fontSize: 13.5, color: T.muted, lineHeight: 1.5 }}>
                Schedule your next community dinner, fundraiser, or gathering to track RSVPs, ticket
                goals, and guest reminders in one place.
              </p>
            </div>
          )}

          <div style={{ fontSize: 12.5, color: T.muted, lineHeight: 1.5 }}>{AFTER_EVENT_COPY}</div>
        </section>

        <section aria-label="Calendar" style={S.card}>
          <div style={S.between}>
            <span style={S.eyebrow}>CALENDAR · {calMonthName.toUpperCase()}</span>
            {onGoToCalendar ? (
              <button type="button" onClick={onGoToCalendar} style={S.ghostBtn}>
                Events, deadlines and obligations on one page
              </button>
            ) : (
              <span style={{ fontSize: 11.5, color: T.muted }}>
                Events, deadlines and obligations on one page
              </span>
            )}
          </div>
          <div style={{ ...S.shortWeek, fontWeight: typography.bold }}>
            {MONDAY_FIRST_WEEKDAYS_SHORT.map((d, i) => (
              <span key={`${d}-${i}`}>{d}</span>
            ))}
          </div>
          <div style={S.shortWeek}>
            {calCells.map((cell) => {
              if (cell.day === null) return <span key={cell.key} aria-hidden="true" />;
              const tone = cell.primaryKind ? getCalendarCategoryTone(cell.primaryKind) : null;
              const color = tone ? tone.ink : T.muted;
              const background = tone ? tone.softBg : 'transparent';
              const fontWeight = tone ? typography.bold : typography.medium;
              return (
                <span
                  key={cell.key}
                  data-calendar-day={cell.day}
                  data-calendar-kind={cell.primaryKind ?? 'none'}
                  style={{ padding: '6px 0', borderRadius: 6, color, background, fontWeight }}
                >
                  {cell.day}
                </span>
              );
            })}
          </div>
          <div style={S.calList}>
            {monthEntries.length > 0 ? (
              monthEntries.map((entry) => {
                const tone = getCalendarCategoryTone(entry.kind);
                if (entry.kind === 'event' && entry.eventId && onSelectEvent) {
                  return (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() => onSelectEvent(entry.eventId!)}
                      style={{ ...S.calEventBtn, color: tone.ink }}
                    >
                      <strong style={{ fontWeight: typography.bold }}>{entry.day}</strong>{' '}
                      {entry.title}
                    </button>
                  );
                }
                return (
                  <span key={entry.id} style={{ color: tone.ink }}>
                    <strong style={{ fontWeight: typography.bold }}>{entry.day}</strong>{' '}
                    {entry.title}
                    {entry.kind === 'event' ? '' : `, ${entry.sourceLabel}`}
                  </span>
                );
              })
            ) : (
              <span style={{ color: T.muted }}>
                No events, grant deadlines, or finance obligations scheduled in {calMonthName}.
              </span>
            )}
          </div>
        </section>
      </div>

      {remainingUpcoming.length > 0 ? (
        <div style={{ ...S.cardGrid, marginBottom: '2rem' }}>
          {remainingUpcoming.map((event) => (
            <EventCard
              key={event.id}
              event={event}
              rsvps={rsvps}
              tickets={tickets}
              onClick={() => onSelectEvent?.(event.id)}
            />
          ))}
        </div>
      ) : null}

      {pastEvents.length > 0 && (
        <div>
          <h3
            style={{
              fontFamily: typography.serif,
              fontSize: typography['2xl'],
              fontWeight: typography.extrabold,
              color: T.muted,
              marginBottom: '1rem',
              marginTop: 0,
            }}
          >
            Past Events
          </h3>
          <div style={S.cardGrid}>
            {pastEvents.slice(0, PAST_EVENTS_PREVIEW).map((event) => (
              <EventCard
                key={event.id}
                event={event}
                rsvps={rsvps}
                tickets={tickets}
                onClick={() => onSelectEvent?.(event.id)}
              />
            ))}
          </div>
          {hiddenPast > 0 && (
            <p
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.75rem',
                flexWrap: 'wrap',
                margin: '1rem 0 0',
                color: T.muted,
                fontSize: typography.sm,
              }}
            >
              <span>
                and {hiddenPast} more past {hiddenPast === 1 ? 'event' : 'events'}
              </span>
              {onGoToCalendar && (
                <button
                  type="button"
                  onClick={onGoToCalendar}
                  style={{
                    background: 'none',
                    border: 'none',
                    padding: 0,
                    fontFamily: 'inherit',
                    fontSize: typography.sm,
                    fontWeight: typography.extrabold,
                    color: T.ink,
                    cursor: 'pointer',
                  }}
                >
                  See every event in the Calendar
                </button>
              )}
            </p>
          )}
        </div>
      )}
    </div>
  );
};
