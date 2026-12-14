import React, { useState, useMemo, useCallback } from 'react';
import { Users, ExternalLink, Zap } from 'lucide-react';
import { radius, typography } from '@styles/tokens';
import { EmptyState } from '@components/ui/EmptyState';
import CustomSelect from '@components/ui/CustomSelect';
import { EVENT_WORKSPACE_TOKENS as T, eventsGlass } from '../theme/workspaceTokens';
import DoorScannerShareCard from './components/DoorScannerShareCard';
import boardStyles from './components/eventBoard.module.css';
import { AttendeeCheckinTable, type AttendeeRecord } from './check-in/AttendeeCheckinTable';
import { AuctionSpotterConsoleModal } from './AuctionSubsection/components/AuctionSpotterConsoleModal';
import styles from './check-in/attendeeCheckin.module.css';

const RSVP_CHECKED_IN = ['checked_in'] as const;
const RSVP_EXPECTED = ['committed', 'attending'] as const;
const RSVP_ALL = [...RSVP_EXPECTED, ...RSVP_CHECKED_IN] as const;

interface EventItem {
  id: string;
  title: string;
  event_date: string;
  location?: string | null;
  [key: string]: unknown;
}

interface RsvpItem {
  id: string;
  event_id: string;
  status: string;
  guest_name?: string | null;
  guest_email?: string | null;
  profiles?: { full_name?: string | null } | null;
  paddle_number?: string | number | null;
  table_number?: string | number | null;
  checked_in_at?: string | null;
  [key: string]: unknown;
}

interface AttendanceSubsectionProps {
  events: EventItem[];
  rsvps: RsvpItem[];
}

const countByStatus = (rsvps: RsvpItem[] | undefined, statuses: readonly string[]) =>
  rsvps?.filter((r) => statuses.includes(r?.status)).length || 0;

function AttendanceBoardSection({
  selectedEvent,
  attendees,
  rsvps,
}: {
  selectedEvent: EventItem;
  attendees: AttendeeRecord[];
  rsvps: RsvpItem[];
}) {
  const totalRoster = attendees.length || countByStatus(rsvps, RSVP_ALL);
  const checkedInCount =
    attendees.filter((a) => a.status === 'checked_in').length ||
    countByStatus(rsvps, RSVP_CHECKED_IN);
  const awaitingCount =
    Math.max(0, totalRoster - checkedInCount) || countByStatus(rsvps, RSVP_EXPECTED);
  const attendancePct = totalRoster > 0 ? Math.round((checkedInCount / totalRoster) * 100) : 0;
  const repeatSupportersCount = attendees.filter((a) => Boolean(a.isVip)).length;
  const newPeopleCount = Math.max(0, checkedInCount - repeatSupportersCount);
  const metrics = [
    {
      label: 'CHECKED IN',
      val: `${checkedInCount} of ${totalRoster}`,
      sub: `${attendancePct} percent of tickets`,
    },
    { label: 'NEW PEOPLE', val: String(newPeopleCount), sub: 'First event with you' },
    { label: 'CHECK-IN', val: 'by phone', sub: 'Staff scanned, Phil matched names' },
  ];
  const breakdownRows = [
    {
      title: 'Repeat donors and members',
      sub: 'On file in Donors, attendance added to their record',
      count: repeatSupportersCount,
    },
    {
      title: 'New to the organization',
      sub: 'Added to Donors as event attendees',
      count: newPeopleCount,
    },
    {
      title: 'Bought a ticket and did not attend',
      sub: 'Phil sends a warm note, no ask',
      count: awaitingCount,
    },
  ];
  const doorNotes = [
    {
      t: 'On the night',
      b: 'Any team phone opens the door list. Scan or tap a name. Works without signal; syncs after.',
    },
    {
      t: 'Walk-ups',
      b: 'Type a name; Phil checks Donors for a match before creating a new person.',
    },
  ];

  return (
    <div className={boardStyles.boardGrid}>
      <section aria-label="Attendance" className={boardStyles.boardCard}>
        <div className={boardStyles.boardHeader}>
          <span className={boardStyles.eyebrow}>{selectedEvent.title} · ATTENDANCE</span>
          <span className={boardStyles.metaText}>
            {new Date(selectedEvent.event_date).toLocaleDateString()}
          </span>
        </div>
        <div className={boardStyles.metricsRow}>
          {metrics.map((m) => (
            <div key={m.label} className={boardStyles.metricBox}>
              <div className={boardStyles.eyebrow}>{m.label}</div>
              <div className={boardStyles.metricValue}>{m.val}</div>
              <div className={boardStyles.metricSub}>{m.sub}</div>
            </div>
          ))}
        </div>
        <div className={boardStyles.stackList}>
          {breakdownRows.map((r) => (
            <div key={r.title} className={boardStyles.rowBox}>
              <div>
                <div className={boardStyles.rowTitle}>{r.title}</div>
                <div className={boardStyles.rowSub}>{r.sub}</div>
              </div>
              <span className={boardStyles.serifStat}>{r.count}</span>
            </div>
          ))}
        </div>
      </section>
      <section aria-label="Check-in" className={boardStyles.boardCard}>
        <div className={boardStyles.boardHeader}>
          <span className={boardStyles.eyebrow}>CHECK-IN AT THE DOOR</span>
          <span className={boardStyles.metaText}>door scanner</span>
        </div>
        {doorNotes.map((n) => (
          <div key={n.t} className={boardStyles.metricBox}>
            <div className={boardStyles.rowTitle}>{n.t}</div>
            <div className={boardStyles.metricSub}>{n.b}</div>
          </div>
        ))}
        <div className={boardStyles.philCallout}>
          <div className={boardStyles.philRow}>
            <span aria-hidden="true" className={boardStyles.philDot} />
            <div>
              <div className={boardStyles.rowTitle}>
                Phil thanks new people by text the next morning
              </div>
              <div className={boardStyles.rowSub}>
                Replies and volunteer requests open in Cases.
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

export const AttendanceSubsection: React.FC<AttendanceSubsectionProps> = ({
  events = [],
  rsvps = [],
}) => {
  const [selectedEventId, setSelectedEventId] = useState<string>(() => events[0]?.id || '');
  const [spotterOpen, setSpotterOpen] = useState(false);
  const [attendeeOverrides, setAttendeeOverrides] = useState<
    Record<string, Partial<AttendeeRecord>>
  >({});

  const selectedEvent = useMemo(() => {
    return events.find((e) => e.id === selectedEventId) || events[0] || null;
  }, [events, selectedEventId]);

  // Transform rsvps into AttendeeRecords with sample gala defaults if empty
  const attendees: AttendeeRecord[] = useMemo(() => {
    if (!selectedEvent) return [];
    const eventRsvps = rsvps.filter((r) => r.event_id === selectedEvent.id);

    if (eventRsvps.length > 0) {
      return eventRsvps.map((r) => {
        const override = attendeeOverrides[r.id] || {};
        const name = (r.guest_name || r.profiles?.full_name || 'Guest name not recorded') as string;
        const email = (r.guest_email || '') as string;
        const status = (override.status || r.status || 'committed') as AttendeeRecord['status'];
        const paddle =
          override.paddleNumber ?? (r.paddle_number ? String(r.paddle_number) : undefined);
        const table = override.tableNumber ?? (r.table_number ? String(r.table_number) : undefined);

        return {
          id: r.id,
          eventId: selectedEvent.id,
          name,
          email,
          status,
          paddleNumber: paddle,
          tableNumber: table,
          checkedInAt:
            override.checkedInAt ??
            (r.checked_in_at
              ? new Date(r.checked_in_at).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })
              : undefined),
          isVip: Boolean(r.is_vip),
        };
      });
    }

    return [];
  }, [selectedEvent, rsvps, attendeeOverrides]);

  const handleCheckIn = useCallback((id: string, paddleNumber?: string) => {
    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setAttendeeOverrides((prev) => ({
      ...prev,
      [id]: {
        ...prev[id],
        status: 'checked_in',
        checkedInAt: timeStr,
        ...(paddleNumber ? { paddleNumber } : {}),
      },
    }));
  }, []);

  const handleUndoCheckIn = useCallback((id: string) => {
    setAttendeeOverrides((prev) => ({
      ...prev,
      [id]: {
        ...prev[id],
        status: 'committed',
        checkedInAt: undefined,
      },
    }));
  }, []);

  const handleUpdatePaddle = useCallback((id: string, paddleNumber: string) => {
    setAttendeeOverrides((prev) => ({
      ...prev,
      [id]: {
        ...prev[id],
        paddleNumber,
      },
    }));
  }, []);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {selectedEvent && (
        <>
          <AttendanceBoardSection
            selectedEvent={selectedEvent}
            attendees={attendees}
            rsvps={rsvps}
          />
          <DoorScannerShareCard event={selectedEvent} />
        </>
      )}

      {events.length > 0 && selectedEvent ? (
        <div
          style={{
            ...eventsGlass('surface'),
            borderRadius: radius['2xl'],
            padding: '1.5rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '1.25rem',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '1rem',
            }}
          >
            <div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.6rem',
                  marginBottom: '0.35rem',
                }}
              >
                {events.length > 1 ? (
                  <CustomSelect
                    variant="inline"
                    value={selectedEventId || selectedEvent.id}
                    onChange={(e) => setSelectedEventId(e.target.value)}
                    aria-label="Select event"
                  >
                    {events.map((ev) => (
                      <option key={ev.id} value={ev.id}>
                        {ev.title}
                      </option>
                    ))}
                  </CustomSelect>
                ) : null}
                <span
                  style={{
                    fontSize: typography.xs,
                    color: T.muted,
                    fontWeight: typography.bold,
                  }}
                >
                  {new Date(selectedEvent.event_date).toLocaleDateString()}{' '}
                  {selectedEvent.location ? `• ${selectedEvent.location}` : ''}
                </span>
              </div>
              <h3
                style={{
                  fontSize: typography.xl,
                  fontWeight: typography.extrabold,
                  color: T.ink,
                  margin: 0,
                }}
              >
                {selectedEvent.title}
              </h3>
            </div>

            <div
              style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}
            >
              <button
                type="button"
                onClick={() => setSpotterOpen(true)}
                className={styles.actionBtnOutline}
              >
                <Zap size={15} /> Spotter Console
              </button>

              <a
                href={`/events/${selectedEvent.id}/stage`}
                target="_blank"
                rel="noreferrer"
                className={styles.actionBtnSolid}
              >
                <ExternalLink size={15} /> Launch Stage Screen
              </a>
            </div>
          </div>

          {attendees.length === 0 ? (
            <p style={{ margin: 0, color: T.muted, fontSize: typography.sm }}>
              No guests are recorded for this event.
            </p>
          ) : (
            <AttendeeCheckinTable
              attendees={attendees}
              onCheckIn={handleCheckIn}
              onUndoCheckIn={handleUndoCheckIn}
              onUpdatePaddle={handleUpdatePaddle}
            />
          )}
        </div>
      ) : (
        <EmptyState
          icon={Users}
          surface="light"
          title="No Attendance Data"
          description="Create events and collect RSVPs to track attendance."
        />
      )}

      {selectedEvent ? (
        <AuctionSpotterConsoleModal
          isOpen={spotterOpen}
          onClose={() => setSpotterOpen(false)}
          eventId={selectedEvent.id}
        />
      ) : null}
    </div>
  );
};
