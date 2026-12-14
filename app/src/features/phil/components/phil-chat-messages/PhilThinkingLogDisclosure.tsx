import React, { useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { Brain, ChevronDown } from 'lucide-react';
import type { PhilLiveToolStep } from '../../hooks/philLiveToolSteps';
import { isPhilLiveActivityEntry, type PhilLiveActivityEntry } from '../../hooks/philLiveActivity';
import { PhilActivityTrail } from './PhilLiveActivityStrip';
import { PhilStepsFold } from './PhilStepsFold';
import { PhilTurnReceiptSection } from './PhilTurnReceiptSection';
import { readPhilTurnReceipt } from '../../runtime/philTurnReceipt';

/**
 * Reviewable "thinking" for a COMPLETED assistant turn. During streaming the
 * live step rows show what Phil is doing; those are dropped when the turn
 * finalizes. `finalizeSuccessfulPhilTurn` snapshots them onto the authoritative
 * message as `thinkingLog`, and this component lets the reader re-open them on
 * any past turn.
 *
 * Phil 3.5: a turn that ran steps folds them into one pill ("Phil worked through
 * 4 steps · 5.3s", `PhilStepsFold`) that opens to "What Phil did". The turn's
 * retained lifecycle (`activityTrail`: phases and the artifact gate's reports)
 * and its receipt (`turnReceipt`: tools offered and called, records each read
 * fed the model, the specialist handback) ride inside the same panel, under the
 * rows. A turn with no steps but a trail or receipt keeps the quiet "Show
 * thinking" toggle, so it stays reviewable.
 *
 * Trail entries round-trip through storage as `unknown[]` and are re-narrowed
 * here; a malformed row is dropped. The receipt is re-narrowed with
 * `readPhilTurnReceipt`. Renders nothing when there is no evidence at all.
 * Under reduced motion the panel fades without moving. No `any`.
 */

interface PhilThinkingLogDisclosureProps {
  thinkingLog?: PhilLiveToolStep[];
  activityTrail?: unknown[];
  turnReceipt?: unknown;
  /** The fold footer ("4 sources · Nothing changed in your records"), from envelope facts only. */
  footer?: string | null;
  /** Open the steps on mount: set inside the answer's Details fold, which is the disclosure. */
  unfolded?: boolean;
}

export function PhilThinkingLogDisclosure({
  thinkingLog,
  activityTrail,
  turnReceipt,
  footer = null,
  unfolded = false,
}: PhilThinkingLogDisclosureProps) {
  const steps: PhilLiveToolStep[] = Array.isArray(thinkingLog) ? thinkingLog : [];
  const trail: PhilLiveActivityEntry[] = Array.isArray(activityTrail)
    ? activityTrail.filter(isPhilLiveActivityEntry)
    : [];
  const receipt = readPhilTurnReceipt(turnReceipt);
  if (steps.length === 0 && trail.length === 0 && receipt === null) return null;

  const extras =
    trail.length > 0 || receipt ? (
      <>
        <PhilActivityTrail entries={trail} />
        {receipt ? <PhilTurnReceiptSection receipt={receipt} /> : null}
      </>
    ) : null;

  if (steps.length > 0) {
    return (
      <PhilStepsFold steps={steps} footer={footer} defaultOpen={unfolded}>
        {extras}
      </PhilStepsFold>
    );
  }
  return <ShowThinkingToggle>{extras}</ShowThinkingToggle>;
}

/** The step-free fallback: a quiet text toggle over the trail and receipt. */
function ShowThinkingToggle({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const reduceMotion = useReducedMotion();

  return (
    <div style={{ marginTop: '0.35rem', width: '100%' }}>
      <button
        type="button"
        data-testid="phil-thinking-log-toggle"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.3rem',
          border: 'none',
          background: 'transparent',
          cursor: 'pointer',
          padding: '0.15rem 0',
          fontSize: '0.75rem',
          fontWeight: 600,
          color: 'var(--ml-color-text-muted)',
        }}
      >
        <Brain size={13} aria-hidden />
        {open ? 'Hide thinking' : 'Show thinking'}
        <ChevronDown
          size={13}
          aria-hidden
          style={{
            transform: open ? 'rotate(180deg)' : 'none',
            transition: reduceMotion ? 'none' : 'transform 0.2s ease',
          }}
        />
      </button>

      <AnimatePresence initial={false}>
        {open ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
          >
            <div
              data-testid="phil-thinking-log"
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '0.4rem',
                marginTop: '0.4rem',
              }}
            >
              {children}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
