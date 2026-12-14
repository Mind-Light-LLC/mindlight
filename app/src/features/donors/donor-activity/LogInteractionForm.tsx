import React, { useState } from 'react';
import DatePicker from '@components/ui/DatePicker';
import { PenLine } from 'lucide-react';
import { DONOR_WORKSPACE_TOKENS as T, ON_ACCENT } from '../donorWorkspaceTokens';
import { DONORS_ACCENT, DONORS_ACCENT_SOFT_BG, DONORS_ACCENT_SOFT_BORDER } from '../donorsAccent';
import { DONOR_INTERACTION_KINDS, type DonorInteractionKind } from '@api';

/**
 * Log one interaction, inline. Not a modal: a note is a five-second act and a
 * dialog would cost more attention than the note itself.
 *
 * Collapsed to a single "Log a note" affordance until clicked, so the donor
 * record's default state is the stream, not a form waiting to be filled.
 */

/**
 * Labels only. The SET and the ORDER come from `DONOR_INTERACTION_KINDS`, which
 * is the same list the table's `kind` check constraint enumerates. This map is
 * typed `Record<DonorInteractionKind, string>` on purpose: adding a kind to the
 * union without adding its label is then a compile error rather than a chip
 * that silently never renders. A second hand-ordered array lived here and had
 * already drifted out of any relationship with the exported one.
 */
const KIND_LABELS: Record<DonorInteractionKind, string> = {
  note: 'Note',
  call: 'Call',
  meeting: 'Meeting',
  email: 'Email',
  letter: 'Letter',
  event: 'Event',
};

interface LogInteractionFormProps {
  /** Resolves to an error message, or null on success. */
  onSave: (input: {
    kind: DonorInteractionKind;
    body: string;
    occurred_at?: string;
  }) => Promise<string | null>;
  /** False when the donor has no derivable key, so nothing can be attributed. */
  enabled: boolean;
}

const chipStyle = (active: boolean): React.CSSProperties => ({
  padding: '0.2rem 0.6rem',
  borderRadius: '999px',
  fontSize: '0.72rem',
  fontWeight: 700,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
  color: active ? ON_ACCENT : T.muted,
  background: active ? DONORS_ACCENT : 'transparent',
  border: `1px solid ${active ? DONORS_ACCENT : T.borderSubtle}`,
});

const LogInteractionForm = ({ onSave, enabled }: LogInteractionFormProps) => {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<DonorInteractionKind>('note');
  const [body, setBody] = useState('');
  const [when, setWhen] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reset = () => {
    setBody('');
    setWhen('');
    setError(null);
    setKind('note');
  };

  const save = async () => {
    if (!body.trim() || saving) return;
    setSaving(true);
    const message = await onSave({
      kind,
      body: body.trim(),
      // A date-only input has no time; anchor it to midday so a timezone shift
      // cannot slide the entry onto the day before.
      occurred_at: when ? new Date(`${when}T12:00:00`).toISOString() : undefined,
    });
    setSaving(false);
    if (message) {
      setError(message);
      return;
    }
    reset();
    setOpen(false);
  };

  if (!enabled) return null;

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.4rem',
          alignSelf: 'flex-start',
          padding: '0.3rem 0.7rem',
          borderRadius: '999px',
          fontSize: '0.75rem',
          fontWeight: 700,
          cursor: 'pointer',
          color: T.accent,
          background: DONORS_ACCENT_SOFT_BG,
          border: `1px solid ${DONORS_ACCENT_SOFT_BORDER}`,
        }}
      >
        <PenLine size={13} /> Log a note
      </button>
    );
  }

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '0.55rem',
        padding: '0.75rem 0.85rem',
        borderRadius: '12px',
        background: T.inkWash,
        border: `1px solid ${T.borderSubtle}`,
      }}
    >
      <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
        {DONOR_INTERACTION_KINDS.map((k) => (
          <button key={k} type="button" onClick={() => setKind(k)} style={chipStyle(kind === k)}>
            {KIND_LABELS[k]}
          </button>
        ))}
      </div>

      <textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        rows={3}
        placeholder="What happened?"
        aria-label="Interaction note"
        style={{
          width: '100%',
          resize: 'vertical',
          padding: '0.5rem 0.6rem',
          borderRadius: '9px',
          fontSize: '0.85rem',
          fontFamily: 'inherit',
          lineHeight: 1.5,
          color: T.ink,
          background: T.card,
          border: `1px solid ${T.borderSubtle}`,
        }}
      />

      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
        <DatePicker value={when} onChange={setWhen} aria-label="When it happened" />
        <span style={{ fontSize: '0.72rem', fontWeight: 600, color: T.faint }}>
          Leave blank for today
        </span>
        <div style={{ flex: 1 }} />
        <button
          type="button"
          onClick={() => {
            reset();
            setOpen(false);
          }}
          style={{
            padding: '0.3rem 0.7rem',
            borderRadius: '999px',
            fontSize: '0.75rem',
            fontWeight: 700,
            cursor: 'pointer',
            color: T.muted,
            background: 'transparent',
            border: `1px solid ${T.borderSubtle}`,
          }}
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={save}
          disabled={saving || !body.trim()}
          style={{
            padding: '0.3rem 0.85rem',
            borderRadius: '999px',
            fontSize: '0.75rem',
            fontWeight: 800,
            cursor: saving || !body.trim() ? 'not-allowed' : 'pointer',
            opacity: saving || !body.trim() ? 0.5 : 1,
            color: ON_ACCENT,
            background: DONORS_ACCENT,
            border: `1px solid ${DONORS_ACCENT}`,
          }}
        >
          {saving ? 'Saving...' : 'Save'}
        </button>
      </div>

      {error && (
        <div style={{ fontSize: '0.75rem', fontWeight: 700, color: T.danger }} role="alert">
          {error}
        </div>
      )}
    </div>
  );
};

export default LogInteractionForm;
