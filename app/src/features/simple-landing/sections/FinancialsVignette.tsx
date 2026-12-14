/**
 * Financials vignette: every dollar lands somewhere real.
 *
 * Loop (12s): donations arrive with their source (Stripe / Mind Light portal,
 * colors from financials/tabs/income/DonationRow) → program chips attach →
 * the Money donut sweeps in by program → the dimension toggle flips to
 * vendors and the donut re-sweeps (the real MoneyBreakdownDonut control) →
 * "Board report ready". Accent mirrors colors.financialManagementAccent.
 *
 * Base styles = final tableau; keyframes own the journey (hidden at 0%).
 */
import React from 'react';
import { Check } from 'lucide-react';

import { VIG, tint } from './vignetteShared';

const GREEN = VIG.accents.financials;
const STRIPE = '#635BFF';
const PORTAL = '#D4AF37';

/** r=40 circle circumference; segment lengths are % shares of it. */
const C = 251.33;
const seg = (pct: number): number => (C * pct) / 100;

interface ArcProps {
  className: string;
  color: string;
  pct: number;
  offsetPct: number;
}

function Arc({ className, color, pct, offsetPct }: ArcProps): JSX.Element {
  return (
    <circle
      className={className}
      cx="50"
      cy="50"
      r="40"
      fill="none"
      stroke={color}
      strokeWidth="11"
      strokeDasharray={`${seg(pct)} ${C - seg(pct)}`}
      strokeDashoffset={-seg(offsetPct)}
    />
  );
}

export function FinancialsStage(): JSX.Element {
  return (
    <div className="fv" aria-hidden="true">
      <div className="fv-rows">
        <div className="fv-row fv-r1">
          <span className="fv-src" style={{ color: STRIPE, background: tint(STRIPE, 0.1) }}>
            Stripe
          </span>
          <span className="fv-amt">+$2,500</span>
          <span className="fv-prog fv-p1">→ Youth Mentorship</span>
        </div>
        <div className="fv-row fv-r2">
          <span className="fv-src" style={{ color: '#8a6d12', background: tint(PORTAL, 0.16) }}>
            Portal
          </span>
          <span className="fv-amt">+$1,000</span>
          <span className="fv-prog fv-p2">→ Food Security</span>
        </div>
      </div>

      <div className="fv-mid">
        <div className="fv-donut">
          <svg viewBox="0 0 100 100" style={{ transform: 'rotate(-90deg)' }}>
            <circle cx="50" cy="50" r="40" fill="none" stroke={VIG.surface} strokeWidth="11" />
            <g className="fv-gp">
              <Arc className="fv-a1" color={VIG.accents.programs} pct={46} offsetPct={0} />
              <Arc className="fv-a2" color={PORTAL} pct={32} offsetPct={46} />
              <Arc className="fv-a3" color="#94a3b8" pct={22} offsetPct={78} />
            </g>
            <g className="fv-gvn">
              <Arc className="fv-b1" color="#0ea5e9" pct={40} offsetPct={0} />
              <Arc className="fv-b2" color="#f59e0b" pct={35} offsetPct={40} />
              <Arc className="fv-b3" color="#94a3b8" pct={25} offsetPct={75} />
            </g>
          </svg>
          <div className="fv-center fv-center-p">
            <strong>$48.2K</strong>
            <span>income</span>
          </div>
          <div className="fv-center fv-center-v">
            <strong>$31.4K</strong>
            <span>to vendors</span>
          </div>
        </div>

        <div className="fv-side">
          <div className="fv-toggle">
            <span className="fv-knob" />
            <span className="fv-t fv-tp">Programs</span>
            <span className="fv-t fv-tv">Vendors</span>
          </div>
          <div className="fv-legends">
            <div className="fv-legend fv-legend-p">
              <span>
                <i style={{ background: VIG.accents.programs }} />
                Youth Mentorship · 46%
              </span>
              <span>
                <i style={{ background: PORTAL }} />
                Food Security · 32%
              </span>
              <span>
                <i style={{ background: '#94a3b8' }} />
                Other programs · 22%
              </span>
            </div>
            <div className="fv-legend fv-legend-v">
              <span>
                <i style={{ background: '#0ea5e9' }} />
                Lakeside Print Co. · 40%
              </span>
              <span>
                <i style={{ background: '#f59e0b' }} />
                Meadow Foods · 35%
              </span>
              <span>
                <i style={{ background: '#94a3b8' }} />
                Other vendors · 25%
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="fv-report">
        <Check size={10} strokeWidth={3} />
        Board report ready
      </div>
    </div>
  );
}

/* Timeline (of 12s): 3–11 rows · 13–19 program chips · 22–38 donut by program ·
   48–52 toggle flip · 52–66 re-sweep by vendor · 72 report · 96–100 fade. */
export const FINANCIALS_CSS = `
.fv { display: flex; flex-direction: column; gap: 10px; height: 100%;
  animation: fv-loop 12s linear infinite; }
@keyframes fv-loop { 0% { opacity: 0; } 2%, 96% { opacity: 1; } 100% { opacity: 0; } }

.fv-rows { display: flex; flex-direction: column; gap: 6px; }
.fv-row { display: flex; align-items: center; gap: 7px; padding: 6px 9px;
  border: 1px solid ${VIG.border}; border-radius: 9px; background: ${VIG.card}; }
.fv-r1 { animation: fv-row1 12s ease infinite; }
.fv-r2 { animation: fv-row2 12s ease infinite; }
@keyframes fv-row1 { 0%, 3% { opacity: 0; transform: translateY(-8px); }
  8%, 100% { opacity: 1; transform: translateY(0); } }
@keyframes fv-row2 { 0%, 6% { opacity: 0; transform: translateY(-8px); }
  11%, 100% { opacity: 1; transform: translateY(0); } }
.fv-src { padding: 2px 7px; border-radius: 999px; font-size: 9px; font-weight: 800; }
.fv-amt { font-size: 11px; font-weight: 800; color: ${VIG.ink};
  font-variant-numeric: tabular-nums; }
.fv-prog { margin-left: auto; font-size: 9.5px; font-weight: 700; color: ${GREEN};
  white-space: nowrap; }
.fv-p1 { animation: fv-p1 12s ease infinite; }
.fv-p2 { animation: fv-p2 12s ease infinite; }
@keyframes fv-p1 { 0%, 13% { opacity: 0; transform: translateX(6px); }
  17%, 100% { opacity: 1; transform: translateX(0); } }
@keyframes fv-p2 { 0%, 15% { opacity: 0; transform: translateX(6px); }
  19%, 100% { opacity: 1; transform: translateX(0); } }

.fv-mid { display: flex; align-items: center; gap: 12px; margin-top: auto; }
.fv-donut { position: relative; width: 108px; height: 108px; flex: none; }
.fv-donut svg { width: 100%; height: 100%; }
.fv-gp circle, .fv-gvn circle { stroke-linecap: butt; }
.fv-gp { animation: fv-gp 12s ease infinite; }
.fv-gvn { opacity: 1; animation: fv-gvn 12s ease infinite; }
@keyframes fv-gp { 0%, 20% { opacity: 0; } 24%, 48% { opacity: 1; } 54%, 100% { opacity: 0; } }
@keyframes fv-gvn { 0%, 52% { opacity: 0; } 58%, 100% { opacity: 1; } }
.fv-a1 { animation: fv-sweep46 12s ease infinite; }
.fv-a2 { animation: fv-sweep32 12s ease infinite; }
.fv-a3 { animation: fv-sweep22 12s ease infinite; }
@keyframes fv-sweep46 { 0%, 22% { stroke-dasharray: 0 ${C}; }
  32%, 100% { stroke-dasharray: ${seg(46)} ${C - seg(46)}; } }
@keyframes fv-sweep32 { 0%, 26% { stroke-dasharray: 0 ${C}; }
  35%, 100% { stroke-dasharray: ${seg(32)} ${C - seg(32)}; } }
@keyframes fv-sweep22 { 0%, 30% { stroke-dasharray: 0 ${C}; }
  38%, 100% { stroke-dasharray: ${seg(22)} ${C - seg(22)}; } }
.fv-b1 { animation: fv-vsweep40 12s ease infinite; }
.fv-b2 { animation: fv-vsweep35 12s ease infinite; }
.fv-b3 { animation: fv-vsweep25 12s ease infinite; }
@keyframes fv-vsweep40 { 0%, 53% { stroke-dasharray: 0 ${C}; }
  61%, 100% { stroke-dasharray: ${seg(40)} ${C - seg(40)}; } }
@keyframes fv-vsweep35 { 0%, 56% { stroke-dasharray: 0 ${C}; }
  64%, 100% { stroke-dasharray: ${seg(35)} ${C - seg(35)}; } }
@keyframes fv-vsweep25 { 0%, 59% { stroke-dasharray: 0 ${C}; }
  66%, 100% { stroke-dasharray: ${seg(25)} ${C - seg(25)}; } }

.fv-center { position: absolute; inset: 0; display: flex; flex-direction: column;
  align-items: center; justify-content: center; gap: 0; }
.fv-center strong { font-family: ${VIG.serif}; font-size: 16px; font-weight: 600;
  color: ${VIG.ink}; letter-spacing: -0.01em; }
.fv-center span { font-size: 8.5px; font-weight: 700; color: ${VIG.faint};
  text-transform: uppercase; letter-spacing: 0.06em; }
.fv-center-p { opacity: 0; animation: fv-cp 12s ease infinite; }
.fv-center-v { animation: fv-cv 12s ease infinite; }
@keyframes fv-cp { 0%, 22% { opacity: 0; } 26%, 48% { opacity: 1; } 54%, 100% { opacity: 0; } }
@keyframes fv-cv { 0%, 52% { opacity: 0; } 58%, 100% { opacity: 1; } }

.fv-side { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 8px; }
.fv-toggle { position: relative; display: inline-flex; align-self: flex-start;
  border: 1px solid ${VIG.borderStrong}; border-radius: 999px; padding: 2px;
  background: ${VIG.surface}; }
.fv-t { position: relative; z-index: 1; padding: 2px 9px; font-size: 9.5px; font-weight: 800;
  color: ${VIG.faint}; }
.fv-tp { animation: fv-tp 12s ease infinite; }
.fv-tv { color: ${VIG.ink}; animation: fv-tv 12s ease infinite; }
@keyframes fv-tp { 0%, 49% { color: ${VIG.ink}; } 53%, 100% { color: ${VIG.faint}; } }
@keyframes fv-tv { 0%, 49% { color: ${VIG.faint}; } 53%, 100% { color: ${VIG.ink}; } }
.fv-knob { position: absolute; top: 2px; bottom: 2px; left: 2px; width: calc(50% - 2px);
  border-radius: 999px; background: ${VIG.card}; border: 1px solid ${VIG.borderStrong};
  box-shadow: 0 1px 3px rgba(26, 26, 23, 0.12);
  transform: translateX(100%); animation: fv-knob 12s ease infinite; }
@keyframes fv-knob { 0%, 49% { transform: translateX(0); }
  53%, 100% { transform: translateX(100%); } }

.fv-legends { position: relative; min-height: 48px; }
.fv-legend { position: absolute; inset: 0; display: flex; flex-direction: column; gap: 4px; }
.fv-legend span { display: flex; align-items: center; gap: 5px; font-size: 9.5px;
  font-weight: 700; color: ${VIG.muted}; white-space: nowrap; overflow: hidden;
  text-overflow: ellipsis; }
.fv-legend i { flex: none; width: 7px; height: 7px; border-radius: 2px; }
.fv-legend-p { opacity: 0; animation: fv-cp 12s ease infinite; }
.fv-legend-v { animation: fv-cv 12s ease infinite; }

.fv-report { display: inline-flex; align-self: flex-start; align-items: center; gap: 5px;
  padding: 4px 10px; border-radius: 999px; font-size: 10px; font-weight: 800;
  color: ${GREEN}; background: ${tint(GREEN, 0.1)}; border: 1px solid ${tint(GREEN, 0.28)};
  animation: fv-report 12s ease infinite; }
@keyframes fv-report { 0%, 71% { opacity: 0; transform: translateY(4px); }
  75%, 100% { opacity: 1; transform: translateY(0); } }
`;
