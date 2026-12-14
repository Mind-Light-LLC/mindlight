import React, { useState } from 'react';
import type { ReviewerRole, ApprovalDecision } from '@api';
import CustomSelect from '@components/ui/CustomSelect';
import { GRANT_WORKSPACE_TOKENS as T, ON_ACCENT } from '../../grantWorkspaceTokens';
import { REVIEWER_ROLES, reviewerRoleLabel } from './approvalRoleModel';

/**
 * The sign-off form: choose a reviewer role, a decision, and an optional note, then
 * record the event. When the advisory permission gate is closed the control is
 * disabled with an honest note; RLS remains the server authority for the actual
 * insert. Presentational plus local form state only; the submit is delegated to the
 * parent through `onSubmit`.
 */

const DECISIONS: readonly { value: ApprovalDecision; label: string }[] = [
  { value: 'approved', label: 'Approve' },
  { value: 'changes_requested', label: 'Request changes' },
  { value: 'rejected', label: 'Reject' },
] as const;

export interface SignOffSubmission {
  reviewerRole: ReviewerRole;
  decision: ApprovalDecision;
  note: string;
}

export interface SignOffControlProps {
  canSignOff: boolean;
  saving: boolean;
  onSubmit: (submission: SignOffSubmission) => void;
}

const controlStyle: React.CSSProperties = {
  color: T.ink,
  background: T.card,
  border: `1px solid ${T.borderSubtle}`,
  borderRadius: '0.5rem',
  padding: '0.35rem 0.6rem',
  fontSize: '0.82rem',
  fontFamily: 'inherit',
};

const SignOffControl: React.FC<SignOffControlProps> = ({ canSignOff, saving, onSubmit }) => {
  const [role, setRole] = useState<ReviewerRole>(REVIEWER_ROLES[0]);
  const [decision, setDecision] = useState<ApprovalDecision>('approved');
  const [note, setNote] = useState('');

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!canSignOff || saving) return;
    onSubmit({ reviewerRole: role, decision, note: note.trim() });
    setNote('');
  };

  return (
    <form
      onSubmit={submit}
      aria-label="Record a sign-off"
      style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}
    >
      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '0.2rem',
            fontSize: '0.72rem',
            color: T.muted,
          }}
        >
          Reviewer role
          <CustomSelect
            aria-label="Reviewer role"
            value={role}
            disabled={!canSignOff}
            onChange={(e) => setRole(e.target.value as ReviewerRole)}
            options={REVIEWER_ROLES.map((r) => ({ value: r, label: reviewerRoleLabel(r) }))}
            style={controlStyle}
          />
        </div>
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '0.2rem',
            fontSize: '0.72rem',
            color: T.muted,
          }}
        >
          Decision
          <CustomSelect
            aria-label="Decision"
            value={decision}
            disabled={!canSignOff}
            onChange={(e) => setDecision(e.target.value as ApprovalDecision)}
            options={DECISIONS.map((d) => ({ value: d.value, label: d.label }))}
            style={controlStyle}
          />
        </div>
      </div>
      <textarea
        aria-label="Note"
        placeholder="Optional note"
        value={note}
        disabled={!canSignOff}
        onChange={(e) => setNote(e.target.value)}
        rows={2}
        style={{ ...controlStyle, resize: 'vertical' }}
      />
      {!canSignOff && (
        <p role="note" style={{ color: T.muted, fontSize: '0.75rem', margin: 0 }}>
          Only a leadership team member can record a sign-off. You can still review the chain and
          history.
        </p>
      )}
      <button
        type="submit"
        disabled={!canSignOff || saving}
        style={{
          alignSelf: 'flex-start',
          color: canSignOff ? ON_ACCENT : T.muted,
          background: canSignOff ? T.gold : 'rgba(26, 26, 23, 0.06)',
          border: 'none',
          borderRadius: '0.55rem',
          padding: '0.4rem 0.9rem',
          fontSize: '0.82rem',
          fontWeight: 600,
          cursor: canSignOff && !saving ? 'pointer' : 'not-allowed',
        }}
      >
        {saving ? 'Recording' : 'Record sign-off'}
      </button>
    </form>
  );
};

export default SignOffControl;
