import React from 'react';
import { ChevronDown, ChevronRight, Eye, MailX } from 'lucide-react';
import Checkbox from '@components/ui/Checkbox';
import type { LetterMessage, LetterRecipient } from '@lib/letters/fillIns';
import {
  DRAFT_ACCENT,
  DRAFT_ACCENT_FILL,
  DRAFT_ACCENT_SOFT,
  HAIRLINE,
  INK,
  MUTED,
} from './philLetterEditorChrome';

/**
 * Step 3: read every version before any of it goes.
 *
 * WHAT IS ON SCREEN IS WHAT SENDS. Each row holds an already-rendered message,
 * built by `buildLetterMessages` in the parent, not a template with a preview
 * pinned to it. The `mailer-send` handler renders nothing of its own, so the
 * words in this list are byte-for-byte the words the recipient receives. A
 * surface that rendered after approval would let someone sign off on text that
 * nobody had read.
 *
 * "Read" is tracked per row and shown as a count, because a list of forty looks
 * identical whether you checked it or scrolled past it. It gates nothing: it is
 * a memory aid, not a lock, and the count says how many you opened rather than
 * claiming the letters are fine.
 */

interface DraftRowProps {
  message: LetterMessage;
  included: boolean;
  opened: boolean;
  onToggleIncluded: () => void;
  onOpen: () => void;
}

function DraftRow({ message, included, opened, onToggleIncluded, onOpen }: DraftRowProps) {
  const [expanded, setExpanded] = React.useState(false);

  const toggle = () => {
    const next = !expanded;
    setExpanded(next);
    if (next) onOpen();
  };

  return (
    <div
      style={{
        border: `1px solid ${HAIRLINE}`,
        borderRadius: 10,
        padding: '0.45rem 0.6rem',
        opacity: included ? 1 : 0.5,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
        <Checkbox
          checked={included}
          onChange={onToggleIncluded}
          color={DRAFT_ACCENT_FILL}
          aria-label={`Include ${message.name || message.to}`}
          style={{ flexShrink: 0 }}
        />
        <button
          type="button"
          onClick={toggle}
          aria-expanded={expanded}
          style={{
            flex: 1,
            minWidth: 0,
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
            background: 'transparent',
            border: 'none',
            padding: 0,
            cursor: 'pointer',
            textAlign: 'left',
            fontFamily: 'inherit',
          }}
        >
          {expanded ? (
            <ChevronDown size={13} style={{ color: MUTED, flex: '0 0 auto' }} />
          ) : (
            <ChevronRight size={13} style={{ color: MUTED, flex: '0 0 auto' }} />
          )}
          <span style={{ minWidth: 0, flex: 1 }}>
            <span
              style={{
                display: 'block',
                fontSize: '0.78rem',
                fontWeight: 700,
                color: INK,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {message.name || message.to}
            </span>
            <span
              style={{
                display: 'block',
                fontSize: '0.68rem',
                color: MUTED,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {message.to}
            </span>
          </span>
          {opened ? (
            <Eye size={13} style={{ color: DRAFT_ACCENT, flex: '0 0 auto' }} aria-label="Read" />
          ) : null}
        </button>
      </div>

      {expanded ? (
        <div
          style={{
            marginTop: '0.5rem',
            padding: '0.55rem 0.65rem',
            borderRadius: 9,
            background: DRAFT_ACCENT_SOFT,
            display: 'flex',
            flexDirection: 'column',
            gap: '0.3rem',
          }}
        >
          <span style={{ fontSize: '0.78rem', fontWeight: 800, color: INK }}>
            {message.subject}
          </span>
          <p
            style={{
              margin: 0,
              fontSize: '0.8rem',
              lineHeight: 1.6,
              color: INK,
              whiteSpace: 'pre-wrap',
            }}
          >
            {message.body}
          </p>
        </div>
      ) : null}
    </div>
  );
}

interface LetterCheckStepProps {
  messages: LetterMessage[];
  /** Addresses the user unchecked. */
  removed: Set<string>;
  onToggleRecipient: (email: string) => void;
  /** Addresses whose draft has been opened at least once. */
  opened: Set<string>;
  onOpened: (email: string) => void;
  /** Parsed but unreachable. Shown so the count is honest, never sent. */
  excluded: LetterRecipient[];
}

export function LetterCheckStep({
  messages,
  removed,
  onToggleRecipient,
  opened,
  onOpened,
  excluded,
}: LetterCheckStepProps) {
  const includedCount = messages.filter((m) => !removed.has(m.to.toLowerCase())).length;
  const readCount = messages.filter((m) => opened.has(m.to.toLowerCase())).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem', flexWrap: 'wrap' }}>
        <span style={{ fontSize: '0.82rem', fontWeight: 800, color: INK }}>
          {includedCount} {includedCount === 1 ? 'letter' : 'letters'} ready to queue
        </span>
        <span style={{ fontSize: '0.7rem', color: MUTED }}>
          You have opened {readCount} of {messages.length}. Open one to read exactly what that
          person receives.
        </span>
      </div>

      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '0.35rem',
          maxHeight: '42vh',
          overflowY: 'auto',
        }}
      >
        {messages.map((message) => {
          const key = message.to.toLowerCase();
          return (
            <DraftRow
              key={key}
              message={message}
              included={!removed.has(key)}
              opened={opened.has(key)}
              onToggleIncluded={() => onToggleRecipient(key)}
              onOpen={() => onOpened(key)}
            />
          );
        })}
      </div>

      {excluded.length > 0 ? (
        <div
          style={{
            display: 'flex',
            gap: '0.4rem',
            alignItems: 'flex-start',
            fontSize: '0.7rem',
            color: INK,
            border: `1px solid ${HAIRLINE}`,
            borderRadius: 9,
            padding: '0.45rem 0.6rem',
          }}
        >
          <MailX size={13} style={{ flex: '0 0 auto', marginTop: 1, color: MUTED }} />
          <span>
            {excluded.length} {excluded.length === 1 ? 'person has' : 'people have'} no usable email
            address, so they are not in this send.
          </span>
        </div>
      ) : null}
    </div>
  );
}
