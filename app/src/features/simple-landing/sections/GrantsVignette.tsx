/**
 * Grants vignette: a funding notice becomes a submission.
 *
 * Loop (11s): a NOFO pdf drops into the dropzone → Phil reads it and the
 * extraction chips pop (award / deadline / milestones) → draft lines wipe in
 * with a 990 citation pill → the pipeline pill hands off In Progress →
 * Submitted. Stage labels and colors mirror the real pipeline
 * (grants/tabs/grant-pipeline-view/constants.ts).
 *
 * Element base styles = the FINAL tableau, so with animations off (reduced
 * motion) the card reads as a finished-workflow still. Keyframes own the
 * journey, starting hidden at 0%.
 */
import React from 'react';
import { FileText, Sparkles } from 'lucide-react';

import { StagePill, VIG, tint } from './vignetteShared';

const PURPLE = VIG.accents.grants;
const IN_PROGRESS = '#F59E0B';
const SUBMITTED = '#A855F7';

export function GrantsStage(): JSX.Element {
  return (
    <div className="gv" aria-hidden="true">
      <div className="gv-drop">
        <span className="gv-drop-hint">Drop a funding notice</span>
        <span className="gv-pdf">
          <FileText size={11} strokeWidth={2.4} />
          FEMA-NOFO-2026.pdf
        </span>
      </div>

      <div className="gv-read">
        <Sparkles size={11} strokeWidth={2.4} />
        Phil is reading the notice…
      </div>

      <div className="gv-chips">
        <StagePill className="gv-c1" color={PURPLE}>
          $200,000 award
        </StagePill>
        <StagePill className="gv-c2" color={PURPLE}>
          Due Sep 15
        </StagePill>
        <StagePill className="gv-c3" color={PURPLE}>
          4 milestones
        </StagePill>
      </div>

      <div className="gv-draft">
        <span className="gv-draft-title">Narrative draft</span>
        <div className="gv-dline gv-l1" />
        <div className="gv-draft-row">
          <div className="gv-dline gv-l2" />
          <span className="gv-cite">990 · 2024</span>
        </div>
        <div className="gv-dline gv-l3" />
      </div>

      <div className="gv-stages">
        <span className="gv-stage">Discovered</span>
        <span className="gv-stage gv-ip">In Progress</span>
        <span className="gv-stage gv-sub">Submitted ✓</span>
      </div>
    </div>
  );
}

/* Timeline (of 11s): 2–8 drop · 9–17 read · 17–26 chips · 30–52 draft+cite ·
   56–68 stage handoff · hold · 96–100 fade for the loop seam. */
export const GRANTS_CSS = `
.gv { display: flex; flex-direction: column; gap: 9px; height: 100%;
  animation: gv-loop 11s linear infinite; }
@keyframes gv-loop { 0% { opacity: 0; } 2%, 96% { opacity: 1; } 100% { opacity: 0; } }

.gv-drop { position: relative; display: flex; align-items: center; justify-content: center;
  height: 44px; border: 1.5px dashed ${tint(PURPLE, 0.45)}; border-radius: 10px;
  background: ${tint(PURPLE, 0.04)}; animation: gv-drop 11s ease infinite; }
.gv-drop-hint { position: absolute; font-size: 10px; font-weight: 600; color: ${VIG.faint};
  animation: gv-hint 11s ease infinite; }
@keyframes gv-hint { 0%, 1% { opacity: 1; } 6%, 97% { opacity: 0; } 100% { opacity: 1; } }
@keyframes gv-drop { 0%, 7% { border-color: ${tint(PURPLE, 0.45)}; }
  9%, 11% { border-color: ${PURPLE}; background: ${tint(PURPLE, 0.1)}; }
  14%, 100% { border-color: ${tint(PURPLE, 0.25)}; } }

.gv-pdf { display: inline-flex; align-items: center; gap: 5px; padding: 4px 9px;
  border-radius: 8px; background: ${VIG.card}; border: 1px solid ${VIG.borderStrong};
  box-shadow: 0 2px 6px rgba(26, 26, 23, 0.1); font-size: 10.5px; font-weight: 700;
  color: ${VIG.ink}; animation: gv-pdf 11s ease infinite; }
@keyframes gv-pdf { 0% { opacity: 0; transform: translateY(-26px) scale(0.96); }
  2% { opacity: 1; } 8% { transform: translateY(0) scale(1); }
  9%, 10% { transform: translateY(0) scale(0.97); } 12%, 100% { transform: translateY(0) scale(1); } }

.gv-read { display: flex; align-items: center; gap: 5px; font-size: 10.5px; font-weight: 600;
  color: ${PURPLE}; min-height: 14px; animation: gv-read 11s ease infinite; }
@keyframes gv-read { 0%, 9% { opacity: 0; } 12%, 24% { opacity: 1; } 28%, 100% { opacity: 0; } }

.gv-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.gv-c1 { animation: gv-chip 11s ease infinite; }
.gv-c2 { animation: gv-chip2 11s ease infinite; }
.gv-c3 { animation: gv-chip3 11s ease infinite; }
@keyframes gv-chip { 0%, 16% { opacity: 0; transform: scale(0.82); }
  19%, 100% { opacity: 1; transform: scale(1); } }
@keyframes gv-chip2 { 0%, 20% { opacity: 0; transform: scale(0.82); }
  23%, 100% { opacity: 1; transform: scale(1); } }
@keyframes gv-chip3 { 0%, 24% { opacity: 0; transform: scale(0.82); }
  27%, 100% { opacity: 1; transform: scale(1); } }

.gv-draft { display: flex; flex-direction: column; gap: 7px; padding: 9px 10px;
  border: 1px solid ${VIG.border}; border-radius: 10px; background: ${VIG.surface};
  animation: gv-draftcard 11s ease infinite; }
@keyframes gv-draftcard { 0%, 28% { opacity: 0; } 32%, 100% { opacity: 1; } }
.gv-draft-title { font-size: 9px; font-weight: 800; letter-spacing: 0.08em;
  text-transform: uppercase; color: ${VIG.faint}; }
.gv-draft-row { display: flex; align-items: center; gap: 7px; }
.gv-dline { height: 6px; border-radius: 3px; background: rgba(26, 26, 23, 0.16);
  transform-origin: left center; }
.gv-l1 { width: 92%; animation: gv-line1 11s ease infinite; }
.gv-l2 { width: 58%; animation: gv-line2 11s ease infinite; }
.gv-l3 { width: 76%; animation: gv-line3 11s ease infinite; }
@keyframes gv-line1 { 0%, 32% { transform: scaleX(0); } 40%, 100% { transform: scaleX(1); } }
@keyframes gv-line2 { 0%, 40% { transform: scaleX(0); } 47%, 100% { transform: scaleX(1); } }
@keyframes gv-line3 { 0%, 48% { transform: scaleX(0); } 55%, 100% { transform: scaleX(1); } }
.gv-cite { flex: none; padding: 2px 6px; border-radius: 999px; font-size: 9px; font-weight: 800;
  color: ${PURPLE}; background: ${tint(PURPLE, 0.1)}; border: 1px solid ${tint(PURPLE, 0.25)};
  animation: gv-cite 11s ease infinite; }
@keyframes gv-cite { 0%, 46% { opacity: 0; transform: scale(0.8); }
  50%, 100% { opacity: 1; transform: scale(1); } }

.gv-stages { display: flex; gap: 6px; margin-top: auto; }
.gv-stage { padding: 3px 9px; border-radius: 999px; font-size: 10px; font-weight: 700;
  color: ${VIG.faint}; background: ${VIG.surface}; border: 1px solid ${VIG.border}; }
.gv-ip { animation: gv-ip 11s ease infinite; }
@keyframes gv-ip {
  0%, 55% { color: ${VIG.faint}; background: ${VIG.surface}; border-color: ${VIG.border}; }
  58%, 65% { color: ${IN_PROGRESS}; background: ${tint(IN_PROGRESS, 0.1)};
    border-color: ${tint(IN_PROGRESS, 0.3)}; }
  69%, 100% { color: ${VIG.faint}; background: ${VIG.surface}; border-color: ${VIG.border}; } }
.gv-sub { color: ${SUBMITTED}; background: ${tint(SUBMITTED, 0.1)};
  border: 1px solid ${tint(SUBMITTED, 0.3)}; animation: gv-sub 11s ease infinite; }
@keyframes gv-sub {
  0%, 66% { color: ${VIG.faint}; background: ${VIG.surface}; border-color: ${VIG.border}; }
  70%, 100% { color: ${SUBMITTED}; background: ${tint(SUBMITTED, 0.1)};
    border-color: ${tint(SUBMITTED, 0.3)}; } }
`;
