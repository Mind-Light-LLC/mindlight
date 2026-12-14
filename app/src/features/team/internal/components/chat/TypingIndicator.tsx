import React from 'react';
import { motion } from 'framer-motion';
import type { TypingParticipant } from '../../../utils/resolveTypingParticipants';

interface TypingIndicatorProps {
  typists: TypingParticipant[];
}

const AVATAR_PX = 18;
const OVERLAP_PX = -6;

const formatLabel = (typists: TypingParticipant[]): string => {
  const names = typists.map((t) => t.name);
  if (names.length === 1) return `${names[0]} is typing`;
  if (names.length === 2) return `${names[0]} and ${names[1]} are typing`;
  return `${names.length} people are typing`;
};

const avatarFrame: React.CSSProperties = {
  width: AVATAR_PX,
  height: AVATAR_PX,
  borderRadius: 6,
  flexShrink: 0,
  boxSizing: 'border-box',
  border: '1.5px solid var(--ml-color-surface-card, #fff)',
};

/**
 * Thin animated "X is typing…" row shown between the message list and composer.
 *
 * Each typist is shown by FACE and not only by name. In a channel where several
 * people talk at once, the name alone makes you read before you know whether the
 * message coming is aimed at you; the avatar answers that at a glance, and it is
 * the same face the message will carry when it lands a second later. The stack
 * overlaps in the order people started typing, matching the label.
 *
 * Phil rides this SAME row rather than getting his own widget: one place to
 * look, and "Phil and Ana are typing" composes for free. He appears as his gold
 * mark instead of a photo, because an agent with a face borrowed from the
 * initials service would read as a person. Before he rode this row, @mentioning
 * him showed nothing at all until his reply landed, which on a grounded turn is
 * ten seconds or more of silence.
 */
const TypingIndicator = ({ typists }: TypingIndicatorProps) => {
  if (typists.length === 0) return null;

  const shown = typists.slice(0, 4);

  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.5rem',
        padding: '0.25rem 1.5rem 0.4rem',
        height: '1.75rem',
        flexShrink: 0,
        background: 'var(--ml-color-surface-card, #fff)',
      }}
    >
      <div style={{ display: 'flex' }} aria-hidden>
        {shown.map((t, i) =>
          t.agent ? (
            <span
              key={t.id}
              title={t.name}
              style={{
                ...avatarFrame,
                marginLeft: i === 0 ? 0 : OVERLAP_PX,
                background: `${t.agent.color}22`,
                color: t.agent.color,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '0.6rem',
                fontWeight: 800,
                lineHeight: 1,
              }}
            >
              {t.agent.initial}
            </span>
          ) : (
            <img
              key={t.id}
              src={t.avatarSrc || undefined}
              alt=""
              title={t.name}
              style={{ ...avatarFrame, marginLeft: i === 0 ? 0 : OVERLAP_PX, objectFit: 'cover' }}
            />
          ),
        )}
      </div>

      <div style={{ display: 'flex', gap: '3px', alignItems: 'center' }} aria-hidden>
        {[0, 1, 2].map((i) => (
          <motion.div
            key={i}
            animate={{ y: [0, -3, 0], opacity: [0.4, 1, 0.4] }}
            transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.15, ease: 'easeInOut' }}
            style={{
              width: '5px',
              height: '5px',
              borderRadius: '50%',
              background: 'var(--ml-color-accent-gold)',
            }}
          />
        ))}
      </div>

      <span
        style={{
          fontSize: '0.72rem',
          color: 'var(--ml-color-text-muted, #999)',
          fontStyle: 'italic',
        }}
      >
        {formatLabel(typists)}
      </span>
    </div>
  );
};

export default TypingIndicator;
