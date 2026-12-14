import React, { useState } from 'react';
import { CheckCircle, UserCheck, Hash } from 'lucide-react';
import type { AttendeeRecord } from './AttendeeCheckinTable';
import styles from './attendeeCheckin.module.css';

interface AttendeeRowItemProps {
  attendee: AttendeeRecord;
  nextAvailablePaddle: string;
  onCheckIn: (id: string, paddleNumber?: string) => void;
  onUndoCheckIn: (id: string) => void;
  onUpdatePaddle: (id: string, paddleNumber: string) => void;
}

export function AttendeeRowItem({
  attendee,
  nextAvailablePaddle,
  onCheckIn,
  onUndoCheckIn,
  onUpdatePaddle,
}: AttendeeRowItemProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [paddleDraft, setPaddleDraft] = useState(attendee.paddleNumber || nextAvailablePaddle);
  const isCheckedIn = attendee.status === 'checked_in';

  const handleStartEdit = () => {
    setPaddleDraft(attendee.paddleNumber || nextAvailablePaddle);
    setIsEditing(true);
  };

  const handleSave = () => {
    if (paddleDraft.trim()) {
      onUpdatePaddle(attendee.id, paddleDraft.trim());
    }
    setIsEditing(false);
  };

  return (
    <div className={isCheckedIn ? styles.rowCheckedIn : styles.row}>
      <div>
        <div className={styles.attendeeName}>
          {attendee.name}
          {attendee.isVip ? <span className={styles.vipBadge}>VIP</span> : null}
        </div>
        <div className={styles.attendeeEmail}>{attendee.email}</div>
      </div>

      <div className={styles.tableCol}>
        {attendee.tableNumber ? `Table ${attendee.tableNumber}` : 'Unassigned'}
      </div>

      <div>
        {isEditing ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
            <input
              type="text"
              value={paddleDraft}
              onChange={(e) => setPaddleDraft(e.target.value.replace(/\D/g, ''))}
              className={styles.paddleInput}
              autoFocus
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSave();
                if (e.key === 'Escape') setIsEditing(false);
              }}
            />
            <button type="button" onClick={handleSave} className={styles.paddleSaveBtn}>
              Save
            </button>
          </div>
        ) : attendee.paddleNumber ? (
          <button type="button" onClick={handleStartEdit} className={styles.paddleBadge}>
            <Hash size={12} /> {attendee.paddleNumber}
          </button>
        ) : (
          <button type="button" onClick={handleStartEdit} className={styles.paddleAssignBtn}>
            + Assign Paddle
          </button>
        )}
      </div>

      <div className={styles.statusCol}>
        {isCheckedIn ? (
          <>
            <span className={styles.checkedInText}>
              <CheckCircle size={15} /> Checked In {attendee.checkedInAt || ''}
            </span>
            <button
              type="button"
              onClick={() => onUndoCheckIn(attendee.id)}
              className={styles.undoBtn}
            >
              Undo
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => onCheckIn(attendee.id, attendee.paddleNumber || nextAvailablePaddle)}
            className={styles.checkInActionBtn}
          >
            <UserCheck size={14} /> Check In
          </button>
        )}
      </div>
    </div>
  );
}
