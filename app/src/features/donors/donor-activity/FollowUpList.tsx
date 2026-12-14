import React, { useState } from 'react';
import DatePicker from '@components/ui/DatePicker';
import { Plus } from 'lucide-react';
import Checkbox from '@components/ui/Checkbox';
import { useAuth } from '@contexts/AuthContext';
import type { DonorTaskRow } from '@api';
import { DONOR_WORKSPACE_TOKENS as T, ON_ACCENT } from '../donorWorkspaceTokens';
import { DONORS_ACCENT, DONORS_ACCENT_SOFT_BG, DONORS_ACCENT_SOFT_BORDER } from '../donorsAccent';
import { dueLabel, isOverdue } from './donorActivityModel';

/**
 * The donor's open follow-ups: one line each, a deadline, and a checkbox that
 * completes it.
 *
 * There is no delete. That is not a design preference: `nonprofit_member_tasks`
 * has no delete policy, so an authenticated caller's delete is denied by RLS,
 * and offering a control that always fails would be a lie in the shape of a
 * button. Complete is the verb the database actually grants.
 *
 * THE SAME RULE APPLIES TO COMPLETE, which is why the viewer id is read here.
 * The follow-up read is org-wide (the SELECT policy is "any member of the org
 * may read every task in it"), so this list legitimately shows follow-ups a
 * teammate owns. The UPDATE policy is NOT org-wide: it demands
 * `assigner = auth.uid() OR assignee = auth.uid()`. A checkbox on a teammate's
 * row is therefore the same lie as a delete button, so rows the viewer cannot
 * complete render the owner instead of a control. Errors that do occur are
 * shown rather than swallowed.
 */

interface FollowUpListProps {
  followUps: DonorTaskRow[];
  onComplete: (taskId: string) => Promise<string | null>;
  onAdd: (input: { title: string; due_date?: string | null }) => Promise<string | null>;
  /** False when the donor has no derivable key, so nothing can be attributed. */
  enabled: boolean;
}

const FollowUpRow = ({
  task,
  onComplete,
  viewerId,
}: {
  task: DonorTaskRow;
  onComplete: (id: string) => Promise<string | null>;
  viewerId: string | null;
}) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const late = isOverdue(task.due_date);
  // Exactly the live UPDATE policy's predicate, mirrored so the control is only
  // offered where the database will honour it.
  const canComplete = Boolean(
    viewerId && (task.assigner_profile_id === viewerId || task.assignee_profile_id === viewerId),
  );
  return (
    <li
      style={{
        display: 'flex',
        alignItems: 'flex-start',
        gap: '0.55rem',
        padding: '0.45rem 0',
        borderTop: `1px solid ${T.borderSubtle}`,
        opacity: busy ? 0.5 : 1,
      }}
    >
      {canComplete ? (
        <Checkbox
          checked={false}
          disabled={busy}
          color={DONORS_ACCENT}
          aria-label={`Complete follow-up: ${task.title}`}
          style={{ marginTop: '0.1rem', flexShrink: 0 }}
          onChange={() => {
            setBusy(true);
            setError(null);
            void onComplete(task.id).then((message) => {
              setBusy(false);
              if (message) setError(message);
            });
          }}
        />
      ) : (
        <span
          aria-hidden="true"
          style={{
            width: '1rem',
            height: '1rem',
            marginTop: '0.15rem',
            flexShrink: 0,
            borderRadius: '4px',
            border: `1px solid ${T.borderSubtle}`,
          }}
        />
      )}
      <div style={{ minWidth: 0, flex: 1 }}>
        <div
          style={{ fontSize: '0.83rem', fontWeight: 700, color: T.ink, overflowWrap: 'anywhere' }}
        >
          {task.title}
        </div>
        <div
          style={{
            fontSize: '0.73rem',
            fontWeight: 700,
            marginTop: '0.1rem',
            color: late ? T.danger : T.muted,
          }}
        >
          {dueLabel(task.due_date)}
          {!canComplete && ' • a teammate owns this'}
        </div>
        {error && (
          <div
            style={{ fontSize: '0.72rem', fontWeight: 700, marginTop: '0.1rem', color: T.danger }}
            role="alert"
          >
            {error}
          </div>
        )}
      </div>
    </li>
  );
};

const AddFollowUp = ({ onAdd }: { onAdd: FollowUpListProps['onAdd'] }) => {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [due, setDue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.35rem',
          marginTop: '0.5rem',
          padding: '0.25rem 0.65rem',
          borderRadius: '999px',
          fontSize: '0.73rem',
          fontWeight: 700,
          cursor: 'pointer',
          color: T.accent,
          background: DONORS_ACCENT_SOFT_BG,
          border: `1px solid ${DONORS_ACCENT_SOFT_BORDER}`,
        }}
      >
        <Plus size={12} /> Add a follow-up
      </button>
    );
  }

  const submit = async () => {
    if (!title.trim() || busy) return;
    setBusy(true);
    // Midday anchor: a date-only value at midnight can slide a day under a
    // timezone offset, which would make a follow-up read as due yesterday.
    const message = await onAdd({
      title: title.trim(),
      due_date: due ? new Date(`${due}T12:00:00`).toISOString() : null,
    });
    setBusy(false);
    if (message) {
      setError(message);
      return;
    }
    setTitle('');
    setDue('');
    setError(null);
    setOpen(false);
  };

  const field: React.CSSProperties = {
    padding: '0.3rem 0.5rem',
    borderRadius: '8px',
    fontSize: '0.78rem',
    fontFamily: 'inherit',
    color: T.ink,
    background: T.card,
    border: `1px solid ${T.borderSubtle}`,
  };

  return (
    <div style={{ marginTop: '0.5rem', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
      <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="What needs doing?"
          aria-label="Follow-up title"
          style={{ ...field, flex: '1 1 12rem', minWidth: 0 }}
        />
        <DatePicker value={due} onChange={setDue} aria-label="Due date" />
        <button
          type="button"
          onClick={submit}
          disabled={busy || !title.trim()}
          style={{
            padding: '0.3rem 0.8rem',
            borderRadius: '999px',
            fontSize: '0.73rem',
            fontWeight: 800,
            cursor: busy || !title.trim() ? 'not-allowed' : 'pointer',
            opacity: busy || !title.trim() ? 0.5 : 1,
            color: ON_ACCENT,
            background: DONORS_ACCENT,
            border: `1px solid ${DONORS_ACCENT}`,
          }}
        >
          Add
        </button>
      </div>
      {error && (
        <div style={{ fontSize: '0.73rem', fontWeight: 700, color: T.danger }} role="alert">
          {error}
        </div>
      )}
    </div>
  );
};

const FollowUpList = ({ followUps, onComplete, onAdd, enabled }: FollowUpListProps) => {
  const { user } = useAuth();
  const viewerId = user?.id ?? null;

  return (
    <section
      style={{
        background: T.card,
        border: `1px solid ${T.borderSubtle}`,
        borderRadius: '16px',
        padding: '1.1rem 1.25rem',
      }}
    >
      <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 900, letterSpacing: '-0.3px' }}>
        Follow-ups
      </h3>

      {followUps.length === 0 ? (
        <p style={{ margin: '0.45rem 0 0', fontSize: '0.82rem', fontWeight: 600, color: T.muted }}>
          {enabled
            ? 'Nothing open for this donor.'
            : 'This donor has no email or name on file, so a follow-up cannot be attached yet.'}
        </p>
      ) : (
        <ul style={{ listStyle: 'none', margin: '0.35rem 0 0', padding: 0 }}>
          {followUps.map((task) => (
            <FollowUpRow key={task.id} task={task} onComplete={onComplete} viewerId={viewerId} />
          ))}
        </ul>
      )}

      {enabled && <AddFollowUp onAdd={onAdd} />}
    </section>
  );
};

export default FollowUpList;
