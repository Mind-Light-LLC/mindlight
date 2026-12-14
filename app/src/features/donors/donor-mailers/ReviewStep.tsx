import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Send } from 'lucide-react';
import Checkbox from '@components/ui/Checkbox';
import { DONOR_WORKSPACE_TOKENS as T, ON_ACCENT } from '../donorWorkspaceTokens';
import { DONORS_ACCENT } from '../donorsAccent';
import { renderMergeFields, type MailerDonor } from './mailerModel';

interface ReviewStepProps {
  /** Reachable recipients after audience resolution (pre manual excludes). */
  eligible: MailerDonor[];
  /** Matched donors with no sendable email; shown honestly, never sent. */
  excluded: MailerDonor[];
  /** Emails the user manually unchecked. */
  removed: Set<string>;
  onToggleRecipient: (email: string) => void;
  subject: string;
  body: string;
  problems: string[];
  queueing: boolean;
  onQueue: () => void;
}

function RecipientRow({
  donor,
  checked,
  onToggle,
  subject,
  body,
}: {
  donor: MailerDonor;
  checked: boolean;
  onToggle: () => void;
  subject: string;
  body: string;
}) {
  const [open, setOpen] = useState(false);
  const email = (donor.email || '').trim();
  return (
    <div
      style={{
        borderRadius: '10px',
        border: `1px solid ${T.borderSubtle}`,
        background: T.card,
        padding: '0.5rem 0.75rem',
        opacity: checked ? 1 : 0.55,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
        <Checkbox
          checked={checked}
          onChange={onToggle}
          color={DONORS_ACCENT}
          aria-label={`Include ${donor.name || email}`}
          style={{ flexShrink: 0 }}
        />
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          style={{
            flex: 1,
            minWidth: 0,
            display: 'flex',
            alignItems: 'center',
            gap: '0.45rem',
            background: 'transparent',
            border: 'none',
            padding: 0,
            cursor: 'pointer',
            textAlign: 'left',
          }}
        >
          {open ? (
            <ChevronDown size={13} color={T.muted} />
          ) : (
            <ChevronRight size={13} color={T.muted} />
          )}
          <span style={{ fontSize: '0.82rem', fontWeight: 800, color: T.ink }}>
            {donor.name || email}
          </span>
          <span
            style={{
              fontSize: '0.74rem',
              fontWeight: 600,
              color: T.muted,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {email}
          </span>
        </button>
      </div>
      {open && (
        <div
          style={{
            marginTop: '0.5rem',
            marginLeft: '1.6rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.25rem',
          }}
        >
          <span style={{ fontSize: '0.8rem', fontWeight: 800, color: T.ink }}>
            {renderMergeFields(subject, donor)}
          </span>
          <p
            style={{
              margin: 0,
              fontSize: '0.8rem',
              fontWeight: 500,
              color: T.muted,
              lineHeight: 1.5,
              whiteSpace: 'pre-wrap',
            }}
          >
            {renderMergeFields(body, donor)}
          </p>
        </div>
      )}
    </div>
  );
}

/**
 * Step 3: the review. Every recipient is listed with their exact rendered
 * note (expand to read it); unchecking removes them. Queueing creates a
 * governed work item — nothing sends until an approver runs it.
 */
export function ReviewStep({
  eligible,
  excluded,
  removed,
  onToggleRecipient,
  subject,
  body,
  problems,
  queueing,
  onQueue,
}: ReviewStepProps) {
  const selectedCount = eligible.filter(
    (d) => !removed.has((d.email || '').trim().toLowerCase()),
  ).length;
  const ready = problems.length === 0 && !queueing;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
      <span style={{ fontSize: '0.8rem', fontWeight: 700, color: T.muted }}>
        {selectedCount} of {eligible.length} reachable donors selected
        {excluded.length > 0 ? ` · ${excluded.length} matched but have no email` : ''}
      </span>

      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '0.4rem',
          maxHeight: '22rem',
          overflowY: 'auto',
        }}
      >
        {eligible.map((donor) => {
          const email = (donor.email || '').trim().toLowerCase();
          return (
            <RecipientRow
              key={email}
              donor={donor}
              checked={!removed.has(email)}
              onToggle={() => onToggleRecipient(email)}
              subject={subject}
              body={body}
            />
          );
        })}
      </div>

      {excluded.length > 0 && (
        <p style={{ margin: 0, fontSize: '0.74rem', fontWeight: 600, color: T.faint }}>
          Not reachable (no email on file): {excluded.map((d) => d.name || 'Unnamed').join(', ')}
        </p>
      )}

      {problems.length > 0 && (
        <ul
          style={{
            margin: 0,
            paddingLeft: '1.1rem',
            fontSize: '0.76rem',
            fontWeight: 600,
            color: T.danger,
          }}
        >
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}

      <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem', flexWrap: 'wrap' }}>
        <button
          type="button"
          disabled={!ready}
          onClick={onQueue}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.4rem',
            padding: '0.55rem 1rem',
            borderRadius: '10px',
            fontSize: '0.82rem',
            fontWeight: 800,
            border: 'none',
            background: DONORS_ACCENT,
            color: ON_ACCENT,
            cursor: ready ? 'pointer' : 'not-allowed',
            opacity: ready ? 1 : 0.55,
          }}
        >
          <Send size={14} /> {queueing ? 'Queuing…' : 'Queue for approval'}
        </button>
        <span style={{ fontSize: '0.72rem', fontWeight: 600, color: T.muted }}>
          Nothing sends yet: an approver reviews this in Sent &amp; Pending, and it sends from
          noreply@mindlight.studio.
        </span>
      </div>
    </div>
  );
}
