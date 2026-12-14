import React, { useState, useMemo } from 'react';
import { Search } from 'lucide-react';
import { AttendeeRowItem } from './AttendeeRowItem';
import styles from './attendeeCheckin.module.css';

export interface AttendeeRecord {
  id: string;
  eventId: string;
  name: string;
  email: string;
  status: 'checked_in' | 'committed' | 'attending';
  paddleNumber?: string;
  tableNumber?: string;
  checkedInAt?: string;
  isVip?: boolean;
}

interface AttendeeCheckinTableProps {
  attendees: AttendeeRecord[];
  onCheckIn: (id: string, paddleNumber?: string) => void;
  onUndoCheckIn: (id: string) => void;
  onUpdatePaddle: (id: string, paddleNumber: string) => void;
}

export function AttendeeCheckinTable({
  attendees,
  onCheckIn,
  onUndoCheckIn,
  onUpdatePaddle,
}: AttendeeCheckinTableProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'checked_in' | 'awaiting'>('all');

  const nextAvailablePaddle = useMemo(() => {
    const used = new Set(
      attendees.map((a) => Number(a.paddleNumber)).filter((n) => Number.isFinite(n) && n > 0),
    );
    let candidate = 101;
    while (used.has(candidate)) {
      candidate++;
    }
    return String(candidate);
  }, [attendees]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    return attendees.filter((a) => {
      const matchSearch =
        !q ||
        a.name.toLowerCase().includes(q) ||
        a.email.toLowerCase().includes(q) ||
        (a.paddleNumber && a.paddleNumber.includes(q)) ||
        (a.tableNumber && a.tableNumber.toLowerCase().includes(q));

      const matchFilter =
        filter === 'all' ||
        (filter === 'checked_in' && a.status === 'checked_in') ||
        (filter === 'awaiting' && a.status !== 'checked_in');

      return matchSearch && matchFilter;
    });
  }, [attendees, search, filter]);

  return (
    <div className={styles.container}>
      <div className={styles.toolbar}>
        <div className={styles.searchWrap}>
          <Search size={16} className={styles.searchIcon} />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, email, paddle # or table..."
            className={styles.searchInput}
          />
        </div>

        <div className={styles.filterGroup}>
          {(['all', 'awaiting', 'checked_in'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setFilter(mode)}
              className={filter === mode ? styles.filterBtnActive : styles.filterBtn}
            >
              {mode === 'all'
                ? 'All Guests'
                : mode === 'awaiting'
                  ? 'Awaiting Arrival'
                  : 'Checked In'}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.tableWrapper}>
        <div className={styles.tableHeader}>
          <span>Attendee</span>
          <span>Table</span>
          <span>Bid Paddle</span>
          <span className={styles.tableHeaderRight}>Check-In Status</span>
        </div>

        <div>
          {filtered.length === 0 ? (
            <div className={styles.emptyState}>No attendees found matching search or filter.</div>
          ) : (
            filtered.map((att) => (
              <AttendeeRowItem
                key={att.id}
                attendee={att}
                nextAvailablePaddle={nextAvailablePaddle}
                onCheckIn={onCheckIn}
                onUndoCheckIn={onUndoCheckIn}
                onUpdatePaddle={onUpdatePaddle}
              />
            ))
          )}
        </div>
      </div>
    </div>
  );
}
