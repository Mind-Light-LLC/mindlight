import { useState, type CSSProperties, type FormEvent } from 'react';
import { volunteerEnquiryApi } from '@api';

/**
 * The stranger's proposal: name, an address the organization can reply to,
 * and a note. Step 3 of the coordination loop (docs/product/COORDINATION_LOOP.md).
 *
 * Posts through the volunteer-enquiry door with no session. The door decides
 * nothing on the organization's behalf: on success the visitor is told, in the
 * door's own words, that the organization decides and will reply by email. A
 * refusal (bad field, closed posting, rate limit) is shown as the sentence the
 * door sent; a transport failure offers the published address as the fallback
 * when there is one, and says so plainly when there is not.
 *
 * The `website` field is a honeypot: rendered out of sight and out of the tab
 * order, never filled by a person. The door answers a filled one with a quiet
 * 200 and records nothing.
 */

const FONT = "'Manrope', system-ui, sans-serif";

const field: CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  padding: '0.65rem 0.75rem',
  borderRadius: 10,
  border: '1px solid rgba(0,0,0,0.14)',
  fontFamily: FONT,
  fontSize: '0.92rem',
  background: '#fff',
};

const label: CSSProperties = {
  display: 'block',
  fontSize: '0.78rem',
  fontWeight: 800,
  color: '#444',
  marginBottom: '0.3rem',
};

const honeypot: CSSProperties = {
  position: 'absolute',
  left: '-10000px',
  width: 1,
  height: 1,
  overflow: 'hidden',
};

export interface VolunteerEnquiryFormProps {
  nonprofitId: string;
  opportunityId: string;
  opportunityTitle: string;
  accent: string;
  onAccent: string;
  /** The published address, or null. Only used when the door cannot be reached. */
  fallbackEmail: string | null;
  onSubmitted?: (enquiryId: string | null) => void;
}

type Phase =
  | { kind: 'idle' }
  | { kind: 'sending' }
  | { kind: 'done'; sentence: string }
  | { kind: 'refused'; message: string };

export function VolunteerEnquiryForm({
  nonprofitId,
  opportunityId,
  opportunityTitle,
  accent,
  onAccent,
  fallbackEmail,
  onSubmitted,
}: VolunteerEnquiryFormProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [note, setNote] = useState('');
  const [website, setWebsite] = useState('');
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (phase.kind === 'sending') return;
    setPhase({ kind: 'sending' });
    const { data, error } = await volunteerEnquiryApi.submit({
      nonprofitId,
      opportunityId,
      name,
      email,
      note: note.trim() ? note : undefined,
      website: website || undefined,
    });
    if (error || !data?.accepted) {
      const reason = error?.message?.trim();
      setPhase({
        kind: 'refused',
        message:
          reason && reason.length > 0
            ? reason
            : 'Your note could not be sent right now. Please try again in a moment.',
      });
      return;
    }
    setPhase({ kind: 'done', sentence: data.sentence });
    onSubmitted?.(data.enquiryId ?? null);
  };

  if (phase.kind === 'done') {
    return (
      <p
        role="status"
        style={{ margin: 0, fontSize: '0.92rem', lineHeight: 1.6, color: '#2f5d3a' }}
      >
        {phase.sentence}
      </p>
    );
  }

  const ids = `enq-${opportunityId}`;
  return (
    <form
      onSubmit={submit}
      aria-label={`Ask to help with ${opportunityTitle}`}
      style={{ display: 'grid', gap: '0.75rem' }}
    >
      <div>
        <label htmlFor={`${ids}-name`} style={label}>
          Your name
        </label>
        <input
          id={`${ids}-name`}
          style={field}
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          maxLength={120}
          autoComplete="name"
        />
      </div>
      <div>
        <label htmlFor={`${ids}-email`} style={label}>
          Email they can reply to
        </label>
        <input
          id={`${ids}-email`}
          type="email"
          style={field}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoComplete="email"
        />
      </div>
      <div>
        <label htmlFor={`${ids}-note`} style={label}>
          Anything they should know (optional)
        </label>
        <textarea
          id={`${ids}-note`}
          style={{ ...field, minHeight: 72, resize: 'vertical' }}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={2000}
        />
      </div>
      <div style={honeypot} aria-hidden="true">
        <label htmlFor={`${ids}-website`}>Website</label>
        <input
          id={`${ids}-website`}
          tabIndex={-1}
          autoComplete="off"
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
        />
      </div>
      {phase.kind === 'refused' && (
        <p
          role="alert"
          style={{ margin: 0, fontSize: '0.85rem', color: '#8a2c2c', lineHeight: 1.5 }}
        >
          {phase.message}
          {fallbackEmail ? (
            <>
              {' '}
              You can also write to{' '}
              <a href={`mailto:${fallbackEmail}`} style={{ color: accent, fontWeight: 700 }}>
                {fallbackEmail}
              </a>
              .
            </>
          ) : null}
        </p>
      )}
      <button
        type="submit"
        disabled={phase.kind === 'sending'}
        style={{
          justifySelf: 'start',
          padding: '0.7rem 1.3rem',
          borderRadius: 10,
          border: 0,
          background: accent,
          color: onAccent,
          fontFamily: FONT,
          fontSize: '0.85rem',
          fontWeight: 800,
          cursor: phase.kind === 'sending' ? 'default' : 'pointer',
          opacity: phase.kind === 'sending' ? 0.7 : 1,
        }}
      >
        {phase.kind === 'sending' ? 'Sending…' : 'Send to the team'}
      </button>
    </form>
  );
}
