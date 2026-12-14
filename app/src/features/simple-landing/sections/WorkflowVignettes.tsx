/**
 * "See it work" — three looping product-workflow vignettes (grants, programs,
 * finances) below the landing hero. Answers the landing critique that atmosphere
 * arrived before evidence: one scroll shows the machine actually working, in
 * the product's own warm-paper visual language.
 *
 * Motion contract: every stage's base styles are its FINAL tableau; keyframes
 * start hidden at 0% and tell the story. The section holds the loops paused
 * until it scrolls into view (IntersectionObserver), and prefers-reduced-motion
 * disables the animations entirely, leaving three honest stills.
 */
import React from 'react';

import { FinancialsStage, FINANCIALS_CSS } from './FinancialsVignette';
import { GrantsStage, GRANTS_CSS } from './GrantsVignette';
import { ProgramsStage, PROGRAMS_CSS } from './ProgramsVignette';
import { useInViewPlay } from './useInViewPlay';
import { SectionHeader, VIG, tint, type VignetteSpec } from './vignetteShared';
import { mediaBelow } from '@styles/breakpoints';

const SPECS: VignetteSpec[] = [
  {
    key: 'grants',
    accent: VIG.accents.grants,
    label: 'Grants',
    title: 'A funding notice becomes a submission',
    line: 'Drop in the NOFO. Phil pulls the award, deadline, and milestones, drafts from your real filings (citations attached), and walks it down the pipeline.',
    Stage: GrantsStage,
    css: GRANTS_CSS,
  },
  {
    key: 'programs',
    accent: VIG.accents.programs,
    label: 'Programs',
    title: 'The field reports itself',
    line: 'A teammate texts a photo from the site. The program logs the delivery, updates people served, and keeps the outcome bar honest.',
    Stage: ProgramsStage,
    css: PROGRAMS_CSS,
  },
  {
    key: 'financials',
    accent: VIG.accents.financials,
    label: 'Finances',
    title: 'Every dollar lands somewhere real',
    line: 'Donations arrive tagged to the program that raised them, and one view answers the board’s first question: by program, or by vendor.',
    Stage: FinancialsStage,
    css: FINANCIALS_CSS,
  },
];

const SECTION_CSS = `
.ml-vig-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: clamp(1rem, 2vw, 1.4rem); width: 100%; }
@media ${mediaBelow('lg')} {
  .ml-vig-grid { grid-template-columns: minmax(0, 1fr); max-width: 560px;
    margin: 0 auto; }
}
/* Hold every loop paused until the section is on screen. */
#see-it-work[data-play='0'] .ml-vig-stage, #see-it-work[data-play='0'] .ml-vig-stage * {
  animation-play-state: paused !important; }
/* Reduced motion: no loops — base styles already read as finished workflows. */
@media (prefers-reduced-motion: reduce) {
  #see-it-work .ml-vig-stage, #see-it-work .ml-vig-stage * { animation: none !important; }
}
`;

/** Mini product window: chromeless panel, accent spine, stage. */
function VignetteCard({ spec }: { spec: VignetteSpec }): JSX.Element {
  const { Stage } = spec;
  return (
    <figure
      style={{
        margin: 0,
        display: 'flex',
        flexDirection: 'column',
        gap: '0.85rem',
        minWidth: 0,
      }}
    >
      <div
        style={{
          position: 'relative',
          borderRadius: 18,
          background: VIG.card,
          border: `1px solid ${VIG.borderStrong}`,
          // One soft accent-tinted shadow frames the panel (no OS chrome).
          boxShadow: `0 1px 2px rgba(26, 26, 23, 0.04), 0 26px 50px -22px ${tint(spec.accent, 0.28)}`,
          overflow: 'hidden',
        }}
      >
        <span
          aria-hidden="true"
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            bottom: 0,
            width: 3,
            background: `linear-gradient(180deg, ${spec.accent}, ${tint(spec.accent, 0.35)})`,
          }}
        />
        <div className="ml-vig-stage" style={{ height: 252, padding: '16px 14px 14px 18px' }}>
          <Stage />
        </div>
      </div>
      <figcaption style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
        <span
          style={{
            alignSelf: 'flex-start',
            padding: '3px 9px',
            borderRadius: 999,
            fontSize: 10.5,
            fontWeight: 800,
            letterSpacing: '0.08em',
            textTransform: 'uppercase',
            color: spec.accent,
            background: tint(spec.accent, 0.09),
            border: `1px solid ${tint(spec.accent, 0.22)}`,
          }}
        >
          {spec.label}
        </span>
        <span
          style={{
            fontFamily: VIG.serif,
            fontSize: 'clamp(1.05rem, 1.6vw, 1.2rem)',
            fontWeight: 600,
            letterSpacing: '-0.01em',
            color: VIG.ink,
          }}
        >
          {spec.title}
        </span>
        <span style={{ fontSize: 13.5, lineHeight: 1.55, color: VIG.muted, fontWeight: 500 }}>
          {spec.line}
        </span>
      </figcaption>
    </figure>
  );
}

/**
 * The section. Rides the page's warm-paper base in both day and night hero
 * modes — the product is warm paper, so the preview is too.
 */
export default function WorkflowVignettes(): JSX.Element {
  const { ref, play } = useInViewPlay();

  return (
    <section
      id="see-it-work"
      ref={ref as React.RefObject<HTMLElement>}
      data-play={play}
      aria-label="See Mind Light work"
      style={{
        position: 'relative',
        zIndex: 1,
        width: '100%',
        padding: 'clamp(3.5rem, 8vh, 6rem) 1.25rem clamp(4rem, 9vh, 6.5rem)',
        display: 'flex',
        justifyContent: 'center',
        fontFamily: VIG.sans,
      }}
    >
      <style>{SECTION_CSS + SPECS.map((s) => s.css).join('\n')}</style>
      <div
        style={{
          width: '100%',
          maxWidth: 1120,
          display: 'flex',
          flexDirection: 'column',
          gap: 'clamp(1.8rem, 4vh, 2.6rem)',
        }}
      >
        <SectionHeader
          eyebrow="See it work"
          title="The machinery, working"
          sub="Three jobs Mind Light runs for a nonprofit every day: grants, programs, and finances, shown the way they actually flow through your workspace."
        />
        <div className="ml-vig-grid">
          {SPECS.map((spec) => (
            <VignetteCard key={spec.key} spec={spec} />
          ))}
        </div>
      </div>
    </section>
  );
}
