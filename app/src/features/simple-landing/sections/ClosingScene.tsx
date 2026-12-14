/**
 * "Come in from the dark" — the closing scene.
 *
 * The page ends where it began: night returns, the beam sweeps down from the
 * upper corner, and it lands on a lit paper panel holding the same nonprofit
 * search the hero opened with. Most landing pages end with a button; this one
 * ends by coming home.
 */
import React from 'react';
import { Link } from 'react-router';
import type { FederatedNonprofit } from '@lib/nonprofitFederatedSearch';

import { NonprofitPicker } from '../components/NonprofitPicker';
import { VIG, tint } from './vignetteShared';
import { mediaUp } from '@styles/breakpoints';

const CLOSING_CSS = `
.cl-beam { position: absolute; inset: 0; pointer-events: none;
  background: conic-gradient(from 152deg at 82% -12%, transparent 0deg,
    rgba(247, 227, 154, 0.14) 7deg, rgba(247, 227, 154, 0.05) 15deg, transparent 22deg);
}
@media (prefers-reduced-motion: no-preference) {
  .cl-beam { animation: cl-breathe 9s ease-in-out infinite; }
}
@keyframes cl-breathe { 0%, 100% { opacity: 0.75; } 50% { opacity: 1; } }
.cl-stars span { position: absolute; width: 2px; height: 2px; border-radius: 50%;
  background: rgba(246, 241, 228, 0.5); }
/* Beam + stars are clipped by their own layer so the section itself can stay
   overflow:visible — the results dropdown has to escape the section and paint
   over the footer below it. */
.cl-decor { position: absolute; inset: 0; overflow: hidden; pointer-events: none; }
/* Search on its own side so results render in open space. */
.cl-grid { display: grid; grid-template-columns: minmax(0, 1fr);
  gap: clamp(1.75rem, 4vh, 2.75rem); align-items: center; text-align: center; }
.cl-copy { max-width: 460px; margin: 0 auto; }
@media ${mediaUp('md')} {
  .cl-grid { grid-template-columns: 0.9fr 1.1fr; gap: clamp(2rem, 4vw, 4rem); text-align: left; }
  .cl-copy { margin: 0; }
}
`;

/** A few fixed stars — deterministic, decorative. */
const STARS: Array<[number, number, number]> = [
  [8, 18, 0.9],
  [16, 9, 0.5],
  [27, 22, 0.7],
  [38, 7, 0.5],
  [52, 15, 0.9],
  [64, 6, 0.6],
  [72, 19, 0.5],
  [90, 12, 0.8],
  [95, 30, 0.5],
];

interface ClosingSceneProps {
  onPick: (row: FederatedNonprofit) => void;
}

export default function ClosingScene({ onPick }: ClosingSceneProps): JSX.Element {
  return (
    <section
      id="come-in"
      style={{
        position: 'relative',
        width: '100%',
        padding: 'clamp(4.5rem, 11vh, 8rem) 1.25rem clamp(5rem, 12vh, 8.5rem)',
        display: 'flex',
        justifyContent: 'center',
        fontFamily: VIG.sans,
        background: `linear-gradient(180deg, ${VIG.night} 0%, #101b27 55%, #16222f 100%)`,
        overflow: 'visible',
        // Lifts the whole scene above the footer, which follows it in the DOM,
        // so the search results can hang over it instead of behind it.
        zIndex: 2,
      }}
    >
      <style>{CLOSING_CSS}</style>
      <div className="cl-decor" aria-hidden="true">
        <div className="cl-beam" />
        <div className="cl-stars" style={{ position: 'absolute', inset: 0 }}>
          {STARS.map(([x, y, o], i) => (
            <span key={i} style={{ left: `${x}%`, top: `${y}%`, opacity: o }} />
          ))}
        </div>
      </div>

      <div className="cl-grid" style={{ position: 'relative', width: '100%', maxWidth: 1040 }}>
        <div className="cl-copy">
          <h2
            style={{
              margin: '0 0 0.7rem',
              fontFamily: VIG.serif,
              fontSize: 'clamp(1.9rem, 4vw, 2.8rem)',
              fontWeight: 500,
              letterSpacing: '-0.015em',
              color: VIG.paperInk,
              textShadow: '0 2px 18px rgba(4, 10, 16, 0.7)',
            }}
          >
            The light is on.
          </h2>
          <p
            style={{
              margin: 0,
              fontSize: 15.5,
              lineHeight: 1.6,
              color: VIG.paperMuted,
              fontWeight: 500,
            }}
          >
            Find your nonprofit. The workspace is already waiting.
          </p>
        </div>

        <div
          style={{
            position: 'relative',
            zIndex: 3,
            width: '100%',
            padding: 'clamp(1rem, 2.5vw, 1.5rem)',
            background: 'linear-gradient(180deg, #F8F4EA 0%, #F4EEE1 100%)',
            border: `1px solid ${tint(VIG.gold, 0.4)}`,
            borderRadius: 20,
            boxShadow: `0 0 0 1px rgba(246, 241, 228, 0.08), 0 30px 80px rgba(0, 0, 0, 0.45), 0 0 60px ${tint(VIG.gold, 0.12)}`,
            textAlign: 'left',
          }}
        >
          <NonprofitPicker
            onPick={onPick}
            autoFocus={false}
            renderFooter={() => (
              <Link
                to="/contact"
                style={{
                  display: 'block',
                  marginTop: '0.45rem',
                  padding: '0.7rem 1rem',
                  fontSize: '13.5px',
                  color: '#4a443d',
                  textDecorationColor: '#c9c2b4',
                  borderTop: '1px solid #eee9dd',
                  textAlign: 'center',
                }}
              >
                Don’t see your nonprofit? Contact us and we’ll add it
              </Link>
            )}
          />
        </div>
      </div>
    </section>
  );
}
