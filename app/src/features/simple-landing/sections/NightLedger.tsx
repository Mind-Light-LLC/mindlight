/**
 * "While you slept" — the night watch, made literal.
 *
 * A dark band (the hero's night sky returns for one beat) where a captain's
 * log prints the small-hours work: each entry stamps in like letterpress on a
 * ~12s loop, ending on the honest note that mornings still belong to humans.
 * Loops pause off-screen; reduced motion shows the full log.
 */
import React from 'react';

import { useInViewPlay } from './useInViewPlay';
import { SectionHeader, SectionShell, VIG, tint } from './vignetteShared';

const ENTRIES = [
  { time: '2:14 AM', text: 'read a $200,000 federal notice; four milestones extracted' },
  { time: '3:02 AM', text: 'flagged a deadline nine days out to the grants owner' },
  { time: '4:41 AM', text: 'reconciled Tuesday’s donations to two programs' },
  { time: '6:00 AM', text: 'morning brief assembled, three items want a human' },
];

/* Each entry stamps in staggered across a 12s loop (was 16s until 2026-09-14; the
   watch read as slow), holds, then the log
   resets. Base state = fully printed (reduced-motion still). */
const LEDGER_CSS = `
#night-ledger[data-play='0'] .nl-entry { animation-play-state: paused !important; }
@media (prefers-reduced-motion: reduce) { #night-ledger .nl-entry { animation: none !important; } }
.nl-entry { animation: 12s ease infinite; }
.nl-e0 { animation-name: nl-e0; }
.nl-e1 { animation-name: nl-e1; }
.nl-e2 { animation-name: nl-e2; }
.nl-e3 { animation-name: nl-e3; }
@keyframes nl-e0 { 0%, 4% { opacity: 0; transform: translateY(7px); }
  10%, 94% { opacity: 1; transform: translateY(0); } 100% { opacity: 0; } }
@keyframes nl-e1 { 0%, 22% { opacity: 0; transform: translateY(7px); }
  28%, 94% { opacity: 1; transform: translateY(0); } 100% { opacity: 0; } }
@keyframes nl-e2 { 0%, 40% { opacity: 0; transform: translateY(7px); }
  46%, 94% { opacity: 1; transform: translateY(0); } 100% { opacity: 0; } }
@keyframes nl-e3 { 0%, 58% { opacity: 0; transform: translateY(7px); }
  64%, 94% { opacity: 1; transform: translateY(0); } 100% { opacity: 0; } }
`;

export default function NightLedger(): JSX.Element {
  const { ref, play } = useInViewPlay();

  return (
    <SectionShell id="night-ledger" night playRef={ref} play={play}>
      <style>{LEDGER_CSS}</style>
      <SectionHeader
        night
        eyebrow="The night watch"
        title="While you slept"
        sub="The machine stands the night watch, so Tuesday morning is just reading."
      />
      <figure
        style={{
          margin: 0,
          maxWidth: 760,
          padding: 'clamp(1.25rem, 2.5vw, 1.9rem)',
          background: VIG.nightRaised,
          border: `1px solid ${VIG.nightHairline}`,
          borderRadius: 16,
          boxShadow: '0 22px 60px rgba(0, 0, 0, 0.35)',
        }}
      >
        <figcaption
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            marginBottom: '1rem',
            fontSize: 10.5,
            fontWeight: 800,
            letterSpacing: '0.1em',
            textTransform: 'uppercase',
            color: tint(VIG.gold, 0.85),
          }}
        >
          <span
            aria-hidden="true"
            style={{
              width: 7,
              height: 7,
              borderRadius: '50%',
              background: VIG.gold,
              boxShadow: `0 0 10px ${tint(VIG.gold, 0.7)}`,
            }}
          />
          Workspace log · last night
        </figcaption>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {ENTRIES.map((entry, i) => (
            <p
              key={entry.time}
              className={`nl-entry nl-e${i}`}
              style={{
                margin: 0,
                display: 'flex',
                gap: 14,
                alignItems: 'baseline',
                borderBottom: i < ENTRIES.length - 1 ? `1px solid ${VIG.nightHairline}` : 'none',
                paddingBottom: i < ENTRIES.length - 1 ? 14 : 0,
              }}
            >
              <span
                style={{
                  flex: 'none',
                  fontSize: 11.5,
                  fontWeight: 800,
                  letterSpacing: '0.06em',
                  color: VIG.gold,
                  fontVariantNumeric: 'tabular-nums',
                  width: 64,
                }}
              >
                {entry.time}
              </span>
              <span
                style={{
                  fontFamily: VIG.serif,
                  fontSize: 'clamp(1rem, 1.7vw, 1.2rem)',
                  lineHeight: 1.55,
                  color: VIG.paperInk,
                  fontWeight: 500,
                }}
              >
                {entry.text}
              </span>
            </p>
          ))}
        </div>
        <p
          style={{
            margin: '1.1rem 0 0',
            fontSize: 11.5,
            fontStyle: 'italic',
            color: VIG.paperMuted,
            fontWeight: 500,
          }}
        >
          A composite night in a Mind Light workspace. Nothing ships or sends without a human yes.
        </p>
      </figure>
    </SectionShell>
  );
}
