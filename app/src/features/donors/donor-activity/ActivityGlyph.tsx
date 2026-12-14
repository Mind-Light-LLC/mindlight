import React from 'react';
import { CalendarDays, Gift, ListTodo, Mail, Phone, Send, StickyNote, Users } from 'lucide-react';
import { DONOR_WORKSPACE_TOKENS as T } from '../donorWorkspaceTokens';
import type { ActivityEntryKind } from './donorActivityModel';

/**
 * The small square glyph that opens every timeline row. One per entry kind, so
 * a reader can tell a gift from a call by shape at the left edge without the row
 * spending a second line saying which it is.
 *
 * Money is the only kind that carries its own hue (the scene-lifted success
 * token); everything else takes the workspace accent, so the stream reads as one
 * thing rather than a rainbow.
 */
const GLYPHS: Record<ActivityEntryKind, typeof Gift> = {
  gift: Gift,
  note: StickyNote,
  call: Phone,
  meeting: Users,
  email: Mail,
  letter: Send,
  event: CalendarDays,
  task: ListTodo,
};

/**
 * The money wash, built FROM the token rather than from a copy of its value.
 * Writing `var(--ml-color-success, #3a7d44)` inline here duplicated the token's
 * definition, so a change to the contract's success arm would have silently
 * stopped applying to this one glyph. Same shape `tab-phil-read` uses.
 */
const GIFT_WASH = `color-mix(in srgb, ${T.success} 12%, transparent)`;

const ActivityGlyph = ({ kind, size = 22 }: { kind: ActivityEntryKind; size?: number }) => {
  const Icon = GLYPHS[kind] ?? StickyNote;
  const isGift = kind === 'gift';
  return (
    <span
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        flexShrink: 0,
        borderRadius: '7px',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: isGift ? GIFT_WASH : T.accentSoft,
        color: isGift ? T.success : T.accent,
      }}
    >
      <Icon size={Math.round(size * 0.58)} />
    </span>
  );
};

export default ActivityGlyph;
