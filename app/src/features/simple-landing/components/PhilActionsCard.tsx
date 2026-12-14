import React, { useEffect, useState } from 'react';
// eslint-disable-next-line no-unused-vars
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { HeartHandshake, Mail } from 'lucide-react';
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
import { ActionCard } from './philDocPreviews';

/**
 * PhilActionsCard, the third scripted pass on the hero: Phil reads the donor
 * record, finds who has not been thanked, and STAGES the notes as actions a
 * person approves. The first one is approved on screen, so a visitor sees the
 * whole shape of the product in one loop: read, propose, wait for a yes, act.
 * Purely visual, no backend. Reduced motion shows the finished state.
 */

const PHASES = [
  1000, // 0 ask shown
  1300, // 1 reading donors
  1300, // 2 donors done, gifts running
  700, // 3 gifts done
  3000, // 4 answer streams
  1700, // 5 staged actions appear
  2200, // 6 first action approved
  1500, // 7 hold, then hand back
];

const ANSWER =
  'Twelve gifts since Friday are still unthanked. I drafted each note from the gift record. Nothing sends until you say so.';

export function PhilActionsCard({ active = true, onComplete }: PhilCardProps): JSX.Element {
  const reduced = useReducedMotion();
  const [phase, setPhase] = useState(reduced ? 7 : 0);
  const [typed, setTyped] = useState(reduced ? ANSWER.length : 0);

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
      }, PHASES[current]);
    };
    advance(0);
    return () => clearTimeout(timer);
  }, [active, reduced, onComplete]);

  useEffect(() => {
    if (reduced || phase !== 4) return undefined;
    setTyped(0);
    let i = 0;
    const id = setInterval(() => {
      i += 2;
      setTyped(Math.min(i, ANSWER.length));
      if (i >= ANSWER.length) clearInterval(id);
    }, 30);
    return () => clearInterval(id);
  }, [phase, reduced]);

  const showDonors = phase >= 1;
  const donorsDone = phase >= 2;
  const showGifts = phase >= 2;
  const giftsDone = phase >= 3;
  const showAnswer = phase >= 4;
  const showStaged = phase >= 5;
  const approved = phase >= 6;
  const status = approved
    ? 'Approved'
    : showStaged
      ? 'Waiting on you'
      : showAnswer
        ? 'Staging'
        : 'Thinking';

  return (
    <aside aria-label="Phil staging actions for approval" style={PHIL_SHELL_BASE}>
      <PhilHeader status={status} />

      <AskBubble>Who have we not thanked yet?</AskBubble>

      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: u(0.38),
          marginBottom: showAnswer ? u(0.62) : 0,
        }}
      >
        <AnimatePresence>
          {showDonors && (
            <ToolRow key="d" label="reading your donors" running={!donorsDone} done={donorsDone} />
          )}
          {showGifts && (
            <ToolRow
              key="g"
              label="checking gifts since Friday"
              running={!giftsDone}
              done={giftsDone}
            />
          )}
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {showAnswer && (
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            style={{
              margin: 0,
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

      <AnimatePresence>
        {showStaged && (
          <ActionCard
            key="thanks"
            glyph={<Mail strokeWidth={2.2} style={icon(0.8, GOLD_DEEP)} />}
            title="Thank 12 donors"
            meta="12 notes, each naming the gift and the program it fed"
            state={approved ? 'approved' : 'staged'}
            receipt="12 notes queued · every one still editable"
          />
        )}
        {showStaged && (
          <ActionCard
            key="lapsed"
            glyph={<HeartHandshake strokeWidth={2.2} style={icon(0.8, GREEN)} />}
            title="Check in with 3 lapsed monthly donors"
            meta="Three notes, no ask attached"
            state="staged"
          />
        )}
      </AnimatePresence>
    </aside>
  );
}
