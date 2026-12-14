import { useRef, useState } from 'react';
import { useDevice } from '@contexts/DeviceContext';
import { HOW_IT_WORKS_PERSONAS } from './howItWorksContent';

/**
 * Section 3: keyboard-accessible how-it-works tabs, one per persona.
 *
 * Hand-rolled WAI-ARIA APG tabs (no shared marketing tab primitive exists in
 * the repo; the existing tablists are feature-internal workspace UI): roving
 * tabindex, ArrowLeft/ArrowRight/Home/End, `aria-selected`, labelled panels.
 * No auto-advance, no loops; the panel transition is disabled under reduced
 * motion.
 */
function HowItWorksSection() {
  const { shouldReduceMotion } = useDevice();
  const [activeIndex, setActiveIndex] = useState(0);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const focusTab = (index: number) => {
    const clamped = (index + HOW_IT_WORKS_PERSONAS.length) % HOW_IT_WORKS_PERSONAS.length;
    setActiveIndex(clamped);
    tabRefs.current[clamped]?.focus();
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      focusTab(index + 1);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      focusTab(index - 1);
    } else if (event.key === 'Home') {
      event.preventDefault();
      focusTab(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      focusTab(HOW_IT_WORKS_PERSONAS.length - 1);
    }
  };

  return (
    <section
      className="hp-flow-section"
      aria-labelledby="hp-how-it-works-heading"
      style={{
        position: 'relative',
        zIndex: 1,
        background: '#050b1d',
        color: '#f8fafc',
        padding: '4.5rem 1.5rem',
        fontFamily: '"Manrope", sans-serif',
      }}
    >
      <div style={{ maxWidth: '880px', margin: '0 auto' }}>
        <h2
          id="hp-how-it-works-heading"
          style={{
            fontSize: 'clamp(1.5rem, 3vw, 2.1rem)',
            fontWeight: 900,
            marginBottom: '1.6rem',
          }}
        >
          How it works
        </h2>
        <div
          role="tablist"
          aria-label="How Mind Light works for each persona"
          style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '1.4rem' }}
        >
          {HOW_IT_WORKS_PERSONAS.map((persona, index) => {
            const selected = index === activeIndex;
            return (
              <button
                key={persona.id}
                ref={(el) => {
                  tabRefs.current[index] = el;
                }}
                type="button"
                role="tab"
                id={`hp-hiw-tab-${persona.id}`}
                aria-selected={selected}
                aria-controls={`hp-hiw-panel-${persona.id}`}
                tabIndex={selected ? 0 : -1}
                onClick={() => setActiveIndex(index)}
                onKeyDown={(event) => onKeyDown(event, index)}
                style={{
                  minHeight: '44px',
                  padding: '0.55rem 1.1rem',
                  borderRadius: '999px',
                  fontSize: '0.82rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                  background: selected ? 'rgba(212, 175, 55, 0.16)' : 'rgba(255, 255, 255, 0.04)',
                  border: selected
                    ? '1px solid rgba(212, 175, 55, 0.5)'
                    : '1px solid rgba(255, 255, 255, 0.12)',
                  color: selected ? '#F4DD7E' : '#cbd5e1',
                }}
              >
                {persona.tabLabel}
              </button>
            );
          })}
        </div>
        {HOW_IT_WORKS_PERSONAS.map((persona, index) => {
          const selected = index === activeIndex;
          return (
            <div
              key={persona.id}
              role="tabpanel"
              id={`hp-hiw-panel-${persona.id}`}
              aria-labelledby={`hp-hiw-tab-${persona.id}`}
              hidden={!selected}
              style={{
                animation: selected && !shouldReduceMotion ? 'hpHiwPanelIn 320ms ease' : 'none',
              }}
            >
              {persona.status === 'in_development' && (
                <span
                  style={{
                    display: 'inline-block',
                    marginBottom: '0.9rem',
                    fontSize: '0.62rem',
                    fontWeight: 800,
                    letterSpacing: '0.08em',
                    textTransform: 'uppercase',
                    padding: '3px 10px',
                    borderRadius: '999px',
                    border: '1px solid rgba(148, 163, 184, 0.45)',
                    color: '#94a3b8',
                  }}
                >
                  In development
                </span>
              )}
              <ol
                style={{
                  listStyle: 'none',
                  margin: 0,
                  padding: 0,
                  display: 'grid',
                  gap: '1rem',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                }}
              >
                {persona.steps.map((step, stepIndex) => (
                  <li
                    key={step.title}
                    style={{
                      background: 'rgba(255, 255, 255, 0.03)',
                      border: '1px solid rgba(255, 255, 255, 0.08)',
                      borderRadius: '16px',
                      padding: '1.1rem 1.2rem',
                    }}
                  >
                    <div
                      style={{
                        fontSize: '0.62rem',
                        fontWeight: 800,
                        color: 'rgba(212, 175, 55, 0.85)',
                        marginBottom: '0.4rem',
                      }}
                    >
                      {stepIndex + 1}
                    </div>
                    <h3 style={{ fontSize: '0.95rem', fontWeight: 800, margin: '0 0 0.35rem' }}>
                      {step.title}
                    </h3>
                    <p style={{ fontSize: '0.8rem', color: '#cbd5e1', lineHeight: 1.5, margin: 0 }}>
                      {step.body}
                    </p>
                  </li>
                ))}
              </ol>
            </div>
          );
        })}
      </div>
      <style>
        {`
          @keyframes hpHiwPanelIn {
            from { opacity: 0; transform: translateY(6px); }
            to { opacity: 1; transform: translateY(0); }
          }
        `}
      </style>
    </section>
  );
}

export default HowItWorksSection;
