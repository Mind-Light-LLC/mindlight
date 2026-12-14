/**
 * Programs vignette: the field reports itself.
 *
 * Loop (11s): the program header sits under its emerald spine → a field
 * worker's SMS slides in (photo + "24 kits delivered") → the platform logs it
 * → "students served" rolls 128 → 152 while the outcome bar climbs to 74% →
 * "On track" holds. Mirrors the real program workspace (emerald #059669
 * accent, field messaging via SMS/MMS).
 *
 * Base styles = final tableau; keyframes own the journey (hidden at 0%).
 */
import React from 'react';
import { Check, MessageSquare } from 'lucide-react';

import { StagePill, VIG, tint } from './vignetteShared';

const EMERALD = VIG.accents.programs;

export function ProgramsStage(): JSX.Element {
  return (
    <div className="pv" aria-hidden="true">
      <div className="pv-head">
        <div className="pv-spine" />
        <div>
          <div className="pv-name">Youth Mentorship</div>
          <div className="pv-sub">Program · Fall cohort</div>
        </div>
        <StagePill className="pv-track" color={EMERALD}>
          On track
        </StagePill>
      </div>

      <div className="pv-sms">
        <span className="pv-avatar">
          <MessageSquare size={10} strokeWidth={2.6} />
        </span>
        <div className="pv-bubble">
          <div className="pv-photo" />
          <div className="pv-msg">
            “24 kits delivered, Lincoln Elementary”
            <span className="pv-time">from the field · 2:14 PM</span>
          </div>
        </div>
      </div>
      <div className="pv-logged">
        <Check size={10} strokeWidth={3} />
        Logged to program
      </div>

      <div className="pv-stat">
        <div>
          <div className="pv-stat-label">Students served</div>
          <span className="pv-roll">
            <span className="pv-rollcol">
              <i>128</i>
              <i>134</i>
              <i>141</i>
              <i>152</i>
            </span>
          </span>
        </div>
        <div className="pv-goal">
          <div className="pv-goal-label">
            <span>Outcome goal</span>
            <span className="pv-pct">74%</span>
          </div>
          <div className="pv-bar">
            <div className="pv-fill" />
          </div>
        </div>
      </div>
    </div>
  );
}

/* Timeline (of 11s): 2–8 header · 12–22 SMS in · 26–32 logged · 34–50 roll +
   bar climb · hold · 96–100 fade for the loop seam. */
export const PROGRAMS_CSS = `
.pv { display: flex; flex-direction: column; gap: 10px; height: 100%;
  animation: pv-loop 11s linear infinite; }
@keyframes pv-loop { 0% { opacity: 0; } 2%, 96% { opacity: 1; } 100% { opacity: 0; } }

.pv-head { display: flex; align-items: center; gap: 9px; animation: pv-head 11s ease infinite; }
@keyframes pv-head { 0% { opacity: 0; transform: translateY(6px); }
  6%, 100% { opacity: 1; transform: translateY(0); } }
.pv-spine { width: 3px; align-self: stretch; border-radius: 2px; background: ${EMERALD}; }
.pv-name { font-family: ${VIG.serif}; font-size: 15px; font-weight: 600; color: ${VIG.ink};
  letter-spacing: -0.01em; }
.pv-sub { font-size: 10px; font-weight: 600; color: ${VIG.faint}; margin-top: 1px; }
.pv-track { margin-left: auto; animation: pv-trackpill 11s ease infinite; }
@keyframes pv-trackpill { 0%, 54% { opacity: 0; transform: scale(0.85); }
  58%, 100% { opacity: 1; transform: scale(1); } }

.pv-sms { display: flex; gap: 7px; align-items: flex-start;
  animation: pv-sms 11s cubic-bezier(0.2, 0.9, 0.3, 1.15) infinite; }
@keyframes pv-sms { 0%, 11% { opacity: 0; transform: translateX(26px); }
  17%, 100% { opacity: 1; transform: translateX(0); } }
.pv-avatar { flex: none; width: 20px; height: 20px; border-radius: 50%;
  display: inline-flex; align-items: center; justify-content: center; margin-top: 2px;
  color: #fff; background: ${EMERALD}; }
.pv-bubble { display: flex; gap: 8px; padding: 8px 10px; border-radius: 12px 12px 12px 4px;
  background: ${VIG.surface}; border: 1px solid ${VIG.border}; }
.pv-photo { flex: none; width: 34px; height: 34px; border-radius: 7px;
  background: linear-gradient(135deg, #cfe3d4 0%, #9fc3aa 55%, #6f9b7d 100%);
  border: 1px solid ${VIG.border}; }
.pv-msg { font-size: 10.5px; font-weight: 600; color: ${VIG.ink}; line-height: 1.4;
  display: flex; flex-direction: column; gap: 2px; }
.pv-time { font-size: 9px; font-weight: 600; color: ${VIG.faint}; }

.pv-logged { display: inline-flex; align-items: center; gap: 4px; margin-left: 27px;
  font-size: 9.5px; font-weight: 800; color: ${EMERALD};
  animation: pv-logged 11s ease infinite; }
@keyframes pv-logged { 0%, 25% { opacity: 0; transform: translateY(3px); }
  30%, 100% { opacity: 1; transform: translateY(0); } }

.pv-stat { display: flex; align-items: flex-end; justify-content: space-between; gap: 12px;
  margin-top: auto; padding: 10px 11px; border: 1px solid ${VIG.border}; border-radius: 10px;
  background: ${VIG.card}; animation: pv-stat 11s ease infinite; }
@keyframes pv-stat { 0%, 6% { opacity: 0; } 10%, 100% { opacity: 1; } }
.pv-stat-label { font-size: 9px; font-weight: 800; letter-spacing: 0.08em;
  text-transform: uppercase; color: ${VIG.faint}; margin-bottom: 2px; }
.pv-roll { display: block; height: 26px; overflow: hidden; }
.pv-rollcol { display: flex; flex-direction: column;
  transform: translateY(-78px); animation: pv-roll 11s ease infinite; }
.pv-rollcol i { font-style: normal; font-family: ${VIG.serif}; font-size: 22px;
  font-weight: 600; color: ${VIG.ink}; line-height: 26px; height: 26px; }
@keyframes pv-roll { 0%, 34% { transform: translateY(0); }
  38% { transform: translateY(-26px); } 42% { transform: translateY(-52px); }
  47%, 100% { transform: translateY(-78px); } }

.pv-goal { flex: 1; max-width: 132px; }
.pv-goal-label { display: flex; justify-content: space-between; font-size: 9px;
  font-weight: 700; color: ${VIG.faint}; margin-bottom: 4px; }
.pv-pct { color: ${EMERALD}; animation: pv-pct 11s ease infinite; }
@keyframes pv-pct { 0%, 44% { opacity: 0; } 50%, 100% { opacity: 1; } }
.pv-bar { height: 6px; border-radius: 3px; background: rgba(26, 26, 23, 0.09);
  overflow: hidden; }
.pv-fill { height: 100%; width: 74%; border-radius: 3px;
  background: linear-gradient(90deg, ${tint(EMERALD, 0.75)}, ${EMERALD});
  animation: pv-fill 11s ease infinite; }
@keyframes pv-fill { 0%, 10% { width: 0%; } 20%, 36% { width: 58%; }
  50%, 100% { width: 74%; } }
`;
