import React, { useEffect, useState } from 'react';
// eslint-disable-next-line no-unused-vars
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { Check, UtensilsCrossed } from 'lucide-react';
import {
  PHIL_SHELL_BASE,
  PhilHeader,
  AskBubble,
  ToolRow,
  u,
  icon,
  GOLD,
  GOLD_DEEP,
  GREEN,
} from './philShell';
import type { PhilCardProps } from './philShell';

/**
 * PhilDemoCard — a scripted, looping peek at the real Phil agent UI on the
 * landing hero. It mirrors the in-app visual language (gold Sparkles identity
 * chip, pill-shaped live tool rows with the real status strings, streaming
 * caret, result card) and plays one authentic sequence: read the grants skill,
 * read the programs skill, answer both, then plan a food-delivery program.
 * Purely visual — no backend. Reduced-motion shows the finished state.
 *
 * Sizes come from `u()`, the shared scale unit in `philShell`, so the card
 * grows and shrinks as one object with its box. See that file for why.
 */

// Cumulative phase machine. Index advances on a timer and loops.
const PHASES = [
  { d: 1100 }, // 0 ask shown
  { d: 1500 }, // 1 grants running
  { d: 1500 }, // 2 grants done, programs running
  { d: 800 }, // 3 programs done
  { d: 3600 }, // 4 answer streams
  { d: 900 }, // 5 beat
  { d: 3200 }, // 6 program plan builds
  { d: 1800 }, // 7 hold, then loop
];

const ANSWER =
  'Two grants fit your mission and a program is ready to scale. Want me to plan a food delivery program to match?';

export function PhilDemoCard({ active = true, onComplete }: PhilCardProps): JSX.Element {
  const reduced = useReducedMotion();
  const [phase, setPhase] = useState(reduced ? 7 : 0);
  const [typed, setTyped] = useState(reduced ? ANSWER.length : 0);

  // Phase machine: play once through, then hand back to the showcase. Resets
  // whenever the card takes the stage so it always starts from the top.
  useEffect(() => {
    if (reduced || !active) return undefined;
    setPhase(0);
    setTyped(0);
    let timer: ReturnType<typeof setTimeout>;
    const advance = (current: number) => {
      timer = setTimeout(() => {
        if (current >= PHASES.length - 1) {
          onComplete?.();
          return;
        }
        setPhase(current + 1);
        advance(current + 1);
      }, PHASES[current].d);
    };
    advance(0);
    return () => clearTimeout(timer);
    // onComplete is stabilised by the caller (useCallback).
  }, [active, reduced, onComplete]);

  // Typewriter for the answer during phase 4.
  useEffect(() => {
    if (reduced || phase !== 4) return undefined;
    setTyped(0);
    let i = 0;
    const id = setInterval(() => {
      i += 2;
      setTyped(Math.min(i, ANSWER.length));
      if (i >= ANSWER.length) clearInterval(id);
    }, 34);
    return () => clearInterval(id);
  }, [phase, reduced]);

  const showAsk = phase >= 0;
  const showGrants = phase >= 1;
  const grantsDone = phase >= 2;
  const showPrograms = phase >= 2;
  const programsDone = phase >= 3;
  const showAnswer = phase >= 4;
  const showProgram = phase >= 6;

  return (
    <aside aria-label="Phil, the Mindlight agent, at work" style={PHIL_SHELL_BASE}>
      <PhilHeader status={showProgram ? 'Planning' : showAnswer ? 'Answered' : 'Thinking'} />

      {showAsk && <AskBubble>What can we fund and launch this quarter?</AskBubble>}

      {/* Live tool rows */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: u(0.38),
          marginBottom: showAnswer ? u(0.62) : 0,
        }}
      >
        <AnimatePresence>
          {showGrants && (
            <ToolRow key="g" label="checking your grants" running={!grantsDone} done={grantsDone} />
          )}
          {showPrograms && (
            <ToolRow
              key="p"
              label="reviewing your programs"
              running={!programsDone}
              done={programsDone}
            />
          )}
        </AnimatePresence>
      </div>

      {/* Streaming answer (flush prose + gold caret, like the real chat) */}
      <AnimatePresence>
        {showAnswer && (
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            style={{
              margin: `0 0 ${u(0.12)}`,
              fontSize: u(0.86),
              lineHeight: 1.55,
              fontWeight: 500,
              color: '#fff',
              textShadow: '0 1px 8px rgba(0,0,0,0.45)',
            }}
          >
            {ANSWER.slice(0, typed)}
            {typed < ANSWER.length && (
              <motion.span
                aria-hidden
                animate={{ opacity: [1, 0, 1] }}
                transition={{ duration: 0.9, repeat: Infinity }}
                style={{
                  display: 'inline-block',
                  width: u(0.12),
                  height: '0.95em',
                  background: GOLD,
                  marginLeft: 1,
                  verticalAlign: 'text-bottom',
                }}
              />
            )}
          </motion.p>
        )}
      </AnimatePresence>

      {/* Food-delivery program being planned (result card) */}
      <AnimatePresence>
        {showProgram && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35 }}
            style={{
              marginTop: u(0.62),
              borderRadius: u(0.875),
              border: '1px solid rgba(255, 255, 255, 0.18)',
              background: 'rgba(255, 255, 255, 0.08)',
              padding: `${u(0.75)} ${u(0.85)}`,
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: u(0.5),
                marginBottom: u(0.5),
              }}
            >
              <span
                style={{
                  width: u(1.625),
                  height: u(1.625),
                  flexShrink: 0,
                  borderRadius: u(0.5),
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  background: 'rgba(212,175,55,0.12)',
                  border: '1px solid rgba(212,175,55,0.28)',
                }}
              >
                <UtensilsCrossed strokeWidth={2.2} style={icon(0.8125, GOLD_DEEP)} />
              </span>
              <div style={{ minWidth: 0 }}>
                <div
                  style={{
                    fontSize: u(0.62),
                    fontWeight: 700,
                    color: 'rgba(255,255,255,0.6)',
                    letterSpacing: '0.04em',
                  }}
                >
                  DRAFTING PLAN
                </div>
                <div style={{ fontSize: u(0.85), fontWeight: 700, color: '#fff' }}>
                  Food delivery program
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: u(0.31) }}>
              {[
                'Weekly meal routes mapped',
                'Volunteer roster drafted',
                'Budget matched to a grant',
              ].map((row, i) => (
                <motion.div
                  key={row}
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: reduced ? 0 : 0.35 + i * 0.5 }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: u(0.44),
                    fontSize: u(0.78),
                    color: 'rgba(255,255,255,0.85)',
                  }}
                >
                  <Check strokeWidth={2.6} style={icon(0.8125, GREEN)} />
                  {row}
                </motion.div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </aside>
  );
}
