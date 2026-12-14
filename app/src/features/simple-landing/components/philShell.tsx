import React from 'react';
// eslint-disable-next-line no-unused-vars
import { motion } from 'framer-motion';
import { Sparkles, Loader2, Check, BookOpen, Wrench } from 'lucide-react';

/**
 * philShell — the shared visual language of the scripted Phil cards on the
 * landing hero, and the one place their scale is defined.
 *
 * THE SCALE UNIT. Every size in these cards — type, icon, padding, gap, radius
 * — is a multiple of `--phil-u`, so the card resizes as ONE object instead of a
 * fixed-size block of text sitting inside a fluid box. Before this, the shell
 * was `min(360px, 100vw - 2rem)` while the copy inside it was pinned to the
 * document root in `rem`, which failed at both ends: on a wide display the card
 * held 360px next to a 4.2rem headline and read as a sticker, and under ~380px
 * the box shrank while the text did not, so the tool rows and the "Branded ·
 * ready to present" meta line crushed into ragged wraps.
 *
 * The unit is derived from the card's OWN width (`cqw`, against the container
 * declared by PhilHeroShowcase), not from the viewport. That matters because
 * the wrapper's width is a `min()` of a viewport clamp and a narrow-screen
 * guard; a vw-based font size can only track one of those branches and drifts
 * out of lockstep on the other — which is the narrow-viewport half of the bug.
 * Reading the box itself is correct on every branch by construction.
 *
 * THE RATIO, and why it changed on 2026-09-03. It was 4.4444cqw, which is
 * exactly 16px at the 360px the card was first drawn at. Measured on production
 * at a 1160px laptop, that card was 360x373 — 31% of the viewport wide and 48%
 * of it tall — so it read as a second hero next to the slogan rather than as a
 * demonstration beside it. The ratio is now 5cqw against a narrower box, which
 * holds type at the same optical size while the card itself gets smaller: 264px
 * wide carries a 13.2px unit, 336px carries 16.3px. Shrinking the box alone
 * would have taken the type down with it, because everything here is a multiple
 * of this one number.
 */
// Re-based again 2026-09-14 when the card widened (see PhilHeroShowcase): a
// shallower ratio and a slightly higher ceiling, so the bigger box carries
// bigger previews rather than bigger type. 335px on a phone is a 15.4px unit;
// 456px at the overlay ceiling holds at 17.3px.
export const PHIL_UNIT = 'clamp(0.8rem, 4.6cqw, 1.08rem)';

/** A multiple of the card's scale unit. `u(0.72)` was `0.72rem`. */
export const u = (n: number): string => `calc(var(--phil-u) * ${n})`;

/** Square box at a multiple of the unit — for the lucide icons, whose own
 *  `size` prop only takes px. The CSS wins over the width/height attributes. */
export const icon = (n: number, color: string): React.CSSProperties => ({
  width: u(n),
  height: u(n),
  color,
});

export const GOLD = '#D4AF37';
export const GOLD_DEEP = '#B8860B';
export const READ = '#C6A14E';
export const GREEN = '#22C55E';
export const INDIGO = '#818cf8';

// Shared outlined-glass shell base. Visual only — the showcase wrapper owns
// positioning so the two cards can share one spot and cross-fade.
export const PHIL_SHELL_BASE = {
  '--phil-u': PHIL_UNIT,
  fontSize: 'var(--phil-u)',
  position: 'relative',
  width: '100%',
  padding: `${u(0.95)} ${u(1.05)} ${u(1.05)}`,
  borderRadius: u(1.125),
  background: 'rgba(10, 12, 16, 0.22)',
  border: '1px solid rgba(255, 255, 255, 0.2)',
  backdropFilter: 'blur(3px)',
  WebkitBackdropFilter: 'blur(3px)',
  fontFamily: '"Manrope", sans-serif',
  overflow: 'hidden',
} as React.CSSProperties;

type Tone = 'read' | 'skill' | 'action';
const TONE_COLOR: Record<Tone, string> = { read: READ, skill: GREEN, action: INDIGO };
const ToneIcon = ({ tone }: { tone: Tone }) => {
  if (tone === 'skill') return <Sparkles strokeWidth={2.2} style={icon(0.75, GREEN)} />;
  if (tone === 'action') return <Wrench strokeWidth={2.2} style={icon(0.75, INDIGO)} />;
  return <BookOpen strokeWidth={2.2} style={icon(0.75, READ)} />;
};

interface ToolRowProps {
  label: string;
  running: boolean;
  done: boolean;
  tone?: Tone;
}

export function ToolRow({ label, running, done, tone = 'read' }: ToolRowProps) {
  const c = TONE_COLOR[tone];
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.25 }}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: u(0.44),
        alignSelf: 'flex-start',
        borderRadius: 999,
        border: '1px solid rgba(212, 175, 55, 0.42)',
        background: 'rgba(255, 255, 255, 0.1)',
        padding: `${u(0.32)} ${u(0.7)}`,
        fontSize: u(0.72),
        fontWeight: 600,
        color: 'rgba(255,255,255,0.92)',
      }}
    >
      {done ? (
        <Check strokeWidth={2.6} style={icon(0.75, c)} />
      ) : running ? (
        <Loader2 strokeWidth={2.4} className="animate-spin" style={icon(0.75, c)} />
      ) : (
        <ToneIcon tone={tone} />
      )}
      {running && !done ? '→ ' : ''}
      {/* No duration label: these cards are scripted, so any timing shown
          would be invented precision on a page that promises receipts. */}
      {label}
    </motion.div>
  );
}

/** The Phil identity header (gold Sparkles chip + name + live status). */
export function PhilHeader({ status }: { status: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: u(0.5), marginBottom: u(0.62) }}>
      <span
        style={{
          width: u(1.4),
          height: u(1.4),
          flexShrink: 0,
          borderRadius: u(0.44),
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'linear-gradient(135deg, rgba(212,175,55,0.2), rgba(212,175,55,0.07))',
          border: '1px solid rgba(212,175,55,0.3)',
        }}
      >
        <Sparkles strokeWidth={2.2} style={icon(0.69, GOLD_DEEP)} />
      </span>
      <span
        style={{
          fontSize: u(0.82),
          fontWeight: 700,
          color: '#fff',
          textShadow: '0 1px 6px rgba(0,0,0,0.5)',
        }}
      >
        Phil
      </span>
      <span
        style={{
          marginLeft: 'auto',
          fontSize: u(0.68),
          fontWeight: 700,
          color: 'rgba(255,255,255,0.7)',
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        {status}
      </span>
    </div>
  );
}

/** Right-aligned glass "ask" bubble. */
export function AskBubble({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: u(0.62) }}>
      <div
        style={{
          padding: `${u(0.5)} ${u(0.8)}`,
          borderRadius: `${u(0.75)} ${u(0.75)} ${u(0.25)} ${u(0.75)}`,
          background: 'rgba(255, 255, 255, 0.14)',
          border: '1px solid rgba(255, 255, 255, 0.22)',
          color: '#fff',
          fontSize: u(0.82),
          lineHeight: 1.5,
          fontWeight: 500,
          maxWidth: u(15.6),
        }}
      >
        {children}
      </div>
    </div>
  );
}

export interface PhilCardProps {
  /** When false the card holds at phase 0 (used while another card is on stage). */
  active?: boolean;
  /** Fired once the scripted sequence finishes, so the showcase can advance. */
  onComplete?: () => void;
}
