import React, { useEffect, useState } from 'react';
// eslint-disable-next-line no-unused-vars -- `motion` is used only as <motion.span>, which this rule does not see
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { PHIL_SHELL_BASE, PhilHeader, AskBubble, ToolRow, u, GOLD } from './philShell';
import { composeOrgAnswer, readingLabel } from './philOrgAnswer';
import type { FederatedNonprofit } from '@lib/nonprofitFederatedSearch';
import type { HeroSearchState } from './heroSearchSignal';

/**
 * PhilReadsOrgCard is the hero Phil card once the visitor starts searching:
 * it asks about THEIR organization, reads the register the search row came
 * from, and answers from that row alone (see `philOrgAnswer`). It plays once
 * and holds on the answer; it does not loop. Reduced motion shows the
 * finished answer with no typewriter.
 */

type ActiveSearch = Exclude<HeroSearchState, { status: 'idle' }>;

// 0 ask, 1 reading, 2 read done + summarizing, 3 answer streams.
const PHASE_MS = [450, 1100, 700];
const FINAL_PHASE = PHASE_MS.length;

const ANSWER_STYLE: React.CSSProperties = {
  margin: `0 0 ${u(0.12)}`,
  fontSize: u(0.86),
  lineHeight: 1.55,
  fontWeight: 500,
  color: '#fff',
  textShadow: '0 1px 8px rgba(0,0,0,0.45)',
};

function OrgReading({ org, reduced }: { org: FederatedNonprofit; reduced: boolean }) {
  const answer = composeOrgAnswer(org);
  const [phase, setPhase] = useState(reduced ? FINAL_PHASE : 0);
  const [typed, setTyped] = useState(reduced ? answer.length : 0);

  useEffect(() => {
    if (reduced || phase >= FINAL_PHASE) return undefined;
    const timer = setTimeout(() => setPhase((p) => p + 1), PHASE_MS[phase]);
    return () => clearTimeout(timer);
  }, [phase, reduced]);

  useEffect(() => {
    if (reduced || phase !== FINAL_PHASE) return undefined;
    let i = 0;
    const id = setInterval(() => {
      i += 2;
      setTyped(Math.min(i, answer.length));
      if (i >= answer.length) clearInterval(id);
    }, 30);
    return () => clearInterval(id);
  }, [phase, reduced, answer]);

  const readDone = phase >= 2;
  const summaryDone = phase >= FINAL_PHASE;
  const answering = phase >= FINAL_PHASE;

  return (
    <>
      <PhilHeader status={answering ? 'Answered' : 'Reading'} />
      <AskBubble>Tell me about {org.name}</AskBubble>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: u(0.38),
          marginBottom: answering ? u(0.62) : 0,
        }}
      >
        <AnimatePresence>
          {phase >= 1 && (
            <ToolRow key="read" label={readingLabel(org)} running={!readDone} done={readDone} />
          )}
          {phase >= 2 && (
            <ToolRow
              key="sum"
              label="summarizing what is on record"
              tone="skill"
              running={!summaryDone}
              done={summaryDone}
            />
          )}
        </AnimatePresence>
      </div>
      {answering && (
        <p data-testid="phil-org-answer" style={ANSWER_STYLE}>
          {answer.slice(0, typed)}
          {typed < answer.length && (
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
        </p>
      )}
    </>
  );
}

export function PhilReadsOrgCard({ search }: { search: ActiveSearch }): JSX.Element {
  const reduced = useReducedMotion() ?? false;
  return (
    <aside
      aria-label="Phil, the Mindlight agent, reading your organization"
      style={PHIL_SHELL_BASE}
    >
      {search.status === 'searching' ? (
        <>
          <PhilHeader status="Searching" />
          <AskBubble>Tell me about “{search.query}”</AskBubble>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <ToolRow label="searching public records" running done={false} />
          </div>
        </>
      ) : (
        // Keyed by org so a new highlight restarts the read from the top.
        <OrgReading
          key={`${search.org.id}-${search.org.ein ?? ''}`}
          org={search.org}
          reduced={reduced}
        />
      )}
    </aside>
  );
}
