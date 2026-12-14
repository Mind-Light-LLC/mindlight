import React, { useEffect, useState } from 'react';
// eslint-disable-next-line no-unused-vars
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { Check, FileText } from 'lucide-react';
import {
  PHIL_SHELL_BASE,
  PhilHeader,
  AskBubble,
  ToolRow,
  u,
  icon,
  GOLD_DEEP,
  GREEN,
} from './philShell';
import type { PhilCardProps } from './philShell';
import { LetterPreview, ReportPreview } from './philDocPreviews';

/**
 * PhilReportsCard, the first scripted pass on the hero. Phil builds the
 * branded financial board report and the visitor SEES page one of it, chart
 * and all; then the donor thank-yous, and the visitor sees a letter. The
 * report folds to a one-line receipt once the letters start so the card
 * never grows past the hero. Purely visual; the showcase sequences it with
 * the other passes so only one plays at a time.
 */

const PHASES = [900, 1600, 2800, 1500, 2800, 1600];

/** The folded receipt a finished document leaves behind. */
function DocReceipt({ title, meta }: { title: string; meta: string }): JSX.Element {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: u(0.5),
        marginTop: u(0.45),
        borderRadius: u(0.6),
        border: '1px solid rgba(255, 255, 255, 0.18)',
        background: 'rgba(255, 255, 255, 0.08)',
        padding: `${u(0.45)} ${u(0.6)}`,
      }}
    >
      <FileText strokeWidth={2.2} style={icon(0.85, GOLD_DEEP)} />
      <div style={{ minWidth: 0, fontSize: u(0.74), fontWeight: 700, color: '#fff' }}>
        {title}
        <span style={{ fontWeight: 500, color: 'rgba(255,255,255,0.68)' }}> · {meta}</span>
      </div>
      <Check strokeWidth={2.6} style={{ ...icon(0.8, GREEN), marginLeft: 'auto' }} />
    </motion.div>
  );
}

export function PhilReportsCard({ active = true, onComplete }: PhilCardProps): JSX.Element {
  const reduced = useReducedMotion();
  const [phase, setPhase] = useState(reduced ? 5 : 0);

  useEffect(() => {
    if (reduced || !active) return undefined;
    setPhase(0);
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

  const showReport = phase >= 1;
  const reportDone = phase >= 2;
  const showThanks = phase >= 3;
  const thanksDone = phase >= 4;
  const status = phase === 0 ? 'Thinking' : thanksDone ? 'Ready' : 'Generating';

  return (
    <aside aria-label="Phil generating reports" style={PHIL_SHELL_BASE}>
      <PhilHeader status={status} />

      <AskBubble>Prep me for Thursday&rsquo;s board meeting.</AskBubble>

      <div style={{ display: 'flex', flexDirection: 'column', gap: u(0.38) }}>
        <AnimatePresence>
          {showReport && (
            <ToolRow
              key="r"
              tone="action"
              label="building your financial board report"
              running={!reportDone}
              done={reportDone}
            />
          )}
        </AnimatePresence>
        <AnimatePresence mode="wait">
          {reportDone && !showThanks && <ReportPreview key="page" />}
          {showThanks && (
            <DocReceipt key="folded" title="Financial Board Report" meta="6 pages, branded" />
          )}
        </AnimatePresence>

        <AnimatePresence>
          {showThanks && (
            <ToolRow
              key="t"
              tone="skill"
              label="drafting donor thank-yous"
              running={!thanksDone}
              done={thanksDone}
            />
          )}
        </AnimatePresence>
        <AnimatePresence>{thanksDone && <LetterPreview key="letter" />}</AnimatePresence>
      </div>
    </aside>
  );
}
