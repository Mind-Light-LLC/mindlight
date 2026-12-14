import React from 'react';
import { AlertTriangle, CheckCircle2, ShieldCheck } from 'lucide-react';
import { LETTER_FILL_INS } from '@lib/letters/fillIns';
import { LetterCheckStep } from './LetterCheckStep';
import { LetterWhoStep } from './LetterWhoStep';
import type { LetterSendState } from './useLetterSend';
import { DRAFT_ACCENT, DRAFT_ACCENT_SOFT, HAIRLINE, INK, MUTED } from './philLetterEditorChrome';

/**
 * Address the letter, read every version that will go out, and queue it.
 *
 * The three bands are the job in order: who it is for, what each of them
 * receives, and what queuing actually does. There is no step rail because the
 * whole thing fits in one scroll; a rail is the follow-up cell, and it will
 * split these bands rather than change them.
 *
 * WHAT IS ON SCREEN IS WHAT SENDS. `buildLetterMessages` renders every message
 * before this panel draws it, and the `mailer-send` handler renders nothing of
 * its own, so a person approving from their inbox is approving the words read
 * here. A surface that showed a template and resolved fill-ins afterwards would
 * let someone sign off on text nobody had seen.
 *
 * QUEUED IS NOT SENT, AND THE COPY SAYS SO IN THOSE WORDS. A button labelled
 * Send here would describe something that does not happen.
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

export function LetterSendPanel({ send }: { send: LetterSendState }) {
  if (send.queued) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.45rem',
            fontSize: '0.9rem',
            fontWeight: 800,
            color: DRAFT_ACCENT,
          }}
        >
          <CheckCircle2 size={17} /> {send.queued}
        </span>
        <span style={{ fontSize: '0.78rem', color: MUTED, lineHeight: 1.55 }}>
          Nothing has been sent yet. Approve it from your Home inbox and every letter goes out from
          noreply@mindlight.studio, word for word as you read it above.
        </span>
      </div>
    );
  }

  const fillInHint = LETTER_FILL_INS.map((field) => field.token).join(' ');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <label style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
        <span style={labelStyle}>Subject</span>
        <input
          type="text"
          value={send.subject}
          onChange={(event) => send.setSubject(event.target.value)}
          placeholder="Thank you, {{first_name}}"
          style={inputStyle}
        />
        <span style={{ fontSize: '0.66rem', color: MUTED }}>
          Fill-ins work here and in the letter: {fillInHint}. Each person gets their own copy.
        </span>
      </label>

      <LetterWhoStep
        mode={send.mode}
        onModeChange={send.setMode}
        one={send.one}
        onOneChange={send.setOne}
        pasted={send.pasted}
        onPastedChange={send.setPasted}
        eligible={send.eligible}
        rejected={send.rejected}
        neededFillIns={send.neededFillIns}
        onValueChange={send.setValue}
      />

      {send.messages.length > 0 ? (
        <LetterCheckStep
          messages={send.messages}
          removed={send.removed}
          onToggleRecipient={send.toggleRecipient}
          opened={send.opened}
          onOpened={send.markOpened}
          excluded={send.excluded}
        />
      ) : null}

      <div
        style={{
          display: 'flex',
          gap: '0.45rem',
          alignItems: 'flex-start',
          background: DRAFT_ACCENT_SOFT,
          border: `1px solid ${HAIRLINE}`,
          borderRadius: 10,
          padding: '0.55rem 0.65rem',
        }}
      >
        <ShieldCheck size={15} style={{ flex: '0 0 auto', marginTop: 1, color: DRAFT_ACCENT }} />
        <span style={{ fontSize: '0.74rem', color: INK, lineHeight: 1.55 }}>
          Queuing does not send. It puts these letters in your approval inbox, and they go out only
          when a person approves them. Anyone who has opted out is held back at that point, so the
          number that finally sends can be lower than the number here.
        </span>
      </div>

      {send.problems.length > 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
          {send.problems.map((problem) => (
            <span
              key={problem}
              style={{
                display: 'flex',
                gap: '0.4rem',
                alignItems: 'flex-start',
                fontSize: '0.74rem',
                color: INK,
              }}
            >
              <AlertTriangle
                size={13}
                style={{ flex: '0 0 auto', marginTop: 2, color: DRAFT_ACCENT }}
              />
              {problem}
            </span>
          ))}
        </div>
      ) : null}

      {send.error ? (
        <span style={{ fontSize: '0.76rem', fontWeight: 700, color: INK }}>{send.error}</span>
      ) : null}

      {send.queueing ? (
        <span style={{ fontSize: '0.76rem', color: MUTED }} role="status">
          Queuing the letters…
        </span>
      ) : null}
    </div>
  );
}
