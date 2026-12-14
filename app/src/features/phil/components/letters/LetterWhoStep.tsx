import React from 'react';
import { AlertTriangle, User, Users } from 'lucide-react';
import { LETTER_FILL_INS, MAX_RECIPIENTS, type LetterRecipient } from '@lib/letters/fillIns';
import {
  DRAFT_ACCENT,
  DRAFT_ACCENT_FILL,
  DRAFT_ACCENT_SOFT,
  HAIRLINE,
  INK,
  MUTED,
} from './philLetterEditorChrome';

/**
 * Step 2: who the letter goes to.
 *
 * TWO DOORS, ONE PIPELINE. "Just one person" and "A list" differ only in how
 * many recipients they produce; both end in the same per-recipient render and
 * the same governed queue. That is deliberate: the single send is not a second
 * code path with its own bugs, it is a list of one.
 *
 * WHY A PASTED LIST AND NOT A DONOR PICKER. Resolving a saved donor segment
 * needs the donors data spine (`useMailerData` -> `useDonorList` -> attention
 * signals), and importing that from Phil would pull the whole donors feature
 * into Phil's bundle chunk. A letter also goes to board members, volunteers and
 * funders, none of whom are donors. Donor audiences already have a surface that
 * owns that data, at Donors > Outreach > Mailers. Choosing a saved audience
 * from here is a real follow-up, and it wants the audience resolution moved
 * behind an `@api` barrel first.
 */

const labelStyle: React.CSSProperties = {
  fontSize: '0.62rem',
  fontWeight: 800,
  letterSpacing: '0.08em',
  textTransform: 'uppercase',
  color: MUTED,
};

const inputStyle: React.CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  border: `1px solid ${HAIRLINE}`,
  borderRadius: 9,
  padding: '0.42rem 0.6rem',
  fontSize: '0.82rem',
  fontFamily: 'inherit',
  color: INK,
  background: 'transparent',
};

const fieldColumnStyle: React.CSSProperties = {
  flex: 1,
  minWidth: 160,
  display: 'flex',
  flexDirection: 'column',
  gap: '0.25rem',
};

function ModeButton({
  active,
  onClick,
  icon,
  label,
  hint,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  hint: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      style={{
        flex: 1,
        minWidth: 150,
        display: 'flex',
        alignItems: 'center',
        gap: '0.5rem',
        textAlign: 'left',
        border: `1px solid ${active ? DRAFT_ACCENT_FILL : HAIRLINE}`,
        background: active ? DRAFT_ACCENT_SOFT : 'transparent',
        borderRadius: 11,
        padding: '0.55rem 0.7rem',
        cursor: 'pointer',
        fontFamily: 'inherit',
      }}
    >
      <span style={{ color: active ? DRAFT_ACCENT : MUTED, flex: '0 0 auto' }}>{icon}</span>
      <span style={{ minWidth: 0 }}>
        <span
          style={{
            display: 'block',
            fontSize: '0.8rem',
            fontWeight: 800,
            color: active ? DRAFT_ACCENT : INK,
          }}
        >
          {label}
        </span>
        <span style={{ display: 'block', fontSize: '0.68rem', color: MUTED }}>{hint}</span>
      </span>
    </button>
  );
}

export type WhoMode = 'one' | 'many';

interface LetterWhoStepProps {
  mode: WhoMode;
  onModeChange: (mode: WhoMode) => void;
  /** The single recipient, when mode is 'one'. */
  one: LetterRecipient;
  onOneChange: (recipient: LetterRecipient) => void;
  /** The raw pasted text, when mode is 'many'. Parsing happens in the parent. */
  pasted: string;
  onPastedChange: (value: string) => void;
  /** Parsed and reachable, already deduped. */
  eligible: LetterRecipient[];
  /** Lines the parser could not read. Shown, never sent. */
  rejected: string[];
  /** Fill-in ids the letter actually uses that need a value per person. */
  neededFillIns: string[];
  onValueChange: (email: string, fieldId: string, value: string) => void;
}

export function LetterWhoStep({
  mode,
  onModeChange,
  one,
  onOneChange,
  pasted,
  onPastedChange,
  eligible,
  rejected,
  neededFillIns,
  onValueChange,
}: LetterWhoStepProps) {
  const fields = LETTER_FILL_INS.filter((field) => neededFillIns.includes(field.id));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
        <ModeButton
          active={mode === 'one'}
          onClick={() => onModeChange('one')}
          icon={<User size={16} />}
          label="Just one person"
          hint="One letter, one address"
        />
        <ModeButton
          active={mode === 'many'}
          onClick={() => onModeChange('many')}
          icon={<Users size={16} />}
          label="A list of people"
          hint={`Up to ${MAX_RECIPIENTS} at a time`}
        />
      </div>

      {mode === 'one' ? (
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <label style={fieldColumnStyle}>
            <span style={labelStyle}>Their name</span>
            <input
              type="text"
              value={one.name}
              onChange={(event) => onOneChange({ ...one, name: event.target.value })}
              placeholder="Ada Lovelace"
              style={inputStyle}
            />
          </label>
          <label style={fieldColumnStyle}>
            <span style={labelStyle}>Their email</span>
            <input
              type="email"
              value={one.email}
              onChange={(event) => onOneChange({ ...one, email: event.target.value })}
              placeholder="ada@example.org"
              style={inputStyle}
            />
          </label>
        </div>
      ) : (
        <label style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
          <span style={labelStyle}>Paste the list, one person per line</span>
          <textarea
            value={pasted}
            onChange={(event) => onPastedChange(event.target.value)}
            rows={5}
            placeholder={
              'Ada Lovelace <ada@example.org>\nGrace Hopper, grace@example.org\nkay@example.org'
            }
            style={{ ...inputStyle, lineHeight: 1.55, resize: 'vertical' }}
          />
          <span style={{ fontSize: '0.68rem', color: MUTED }}>
            Name and email, or just an email. Commas and tabs both work, so a paste out of a
            spreadsheet is fine.
          </span>
        </label>
      )}

      {mode === 'many' && (eligible.length > 0 || rejected.length > 0) ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
          <span style={{ fontSize: '0.76rem', fontWeight: 700, color: INK }}>
            {eligible.length} {eligible.length === 1 ? 'person' : 'people'} ready
            {eligible.length > MAX_RECIPIENTS ? `, over the ${MAX_RECIPIENTS} cap` : ''}
          </span>
          {rejected.length > 0 ? (
            <div
              style={{
                display: 'flex',
                gap: '0.4rem',
                alignItems: 'flex-start',
                fontSize: '0.7rem',
                color: INK,
                background: DRAFT_ACCENT_SOFT,
                border: `1px solid ${HAIRLINE}`,
                borderRadius: 9,
                padding: '0.45rem 0.6rem',
              }}
            >
              <AlertTriangle
                size={13}
                style={{ flex: '0 0 auto', marginTop: 1, color: DRAFT_ACCENT }}
              />
              <span>
                {rejected.length} {rejected.length === 1 ? 'line' : 'lines'} could not be read and{' '}
                {rejected.length === 1 ? 'was' : 'were'} left out:{' '}
                <strong>{rejected.slice(0, 3).join(' · ')}</strong>
                {rejected.length > 3 ? ` and ${rejected.length - 3} more` : ''}
              </span>
            </div>
          ) : null}
        </div>
      ) : null}

      {fields.length > 0 && eligible.length > 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
          <span style={labelStyle}>Fill in per person</span>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '0.35rem',
              maxHeight: '30vh',
              overflowY: 'auto',
            }}
          >
            {eligible.map((recipient) => (
              <div
                key={recipient.email}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  flexWrap: 'wrap',
                  border: `1px solid ${HAIRLINE}`,
                  borderRadius: 9,
                  padding: '0.4rem 0.55rem',
                }}
              >
                <span
                  style={{
                    flex: '1 1 140px',
                    minWidth: 0,
                    fontSize: '0.76rem',
                    fontWeight: 700,
                    color: INK,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {recipient.name || recipient.email}
                </span>
                {fields.map((field) => (
                  <input
                    key={field.id}
                    type="text"
                    value={recipient.values[field.id] || ''}
                    onChange={(event) =>
                      onValueChange(recipient.email, field.id, event.target.value)
                    }
                    placeholder={field.label}
                    aria-label={`${field.label} for ${recipient.name || recipient.email}`}
                    style={{ ...inputStyle, flex: '1 1 110px', width: 'auto', fontSize: '0.76rem' }}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
