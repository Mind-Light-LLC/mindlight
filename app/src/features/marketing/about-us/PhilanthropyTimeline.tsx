import React, { useCallback, useState, type KeyboardEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';

import { aboutTheme } from './aboutTheme';
import { PHILANTHROPY_ERAS } from './philanthropyEras';
import { TimelineStage } from './TimelineStage';

const TOTAL = PHILANTHROPY_ERAS.length;
const HALF_COL = 100 / (TOTAL * 2); // % from edge to first / last dot center
const TRACK_SPAN = 100 - HALF_COL * 2; // % width between first and last dot

// ── Single rail node (dot + time label) ─────────────────────────────
interface RailNodeProps {
  index: number;
  time: string;
  active: boolean;
  visited: boolean;
  onSelect: (index: number) => void;
}

const RailNode = ({ index, time, active, visited, onSelect }: RailNodeProps) => (
  <button
    type="button"
    role="tab"
    aria-selected={active}
    aria-label={`Era ${index + 1}: ${time}`}
    onClick={() => onSelect(index)}
    style={{
      position: 'relative',
      zIndex: 1,
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      gap: '0.7rem',
      padding: 0,
      background: 'none',
      border: 'none',
      cursor: 'pointer',
      font: 'inherit',
    }}
  >
    <span
      aria-hidden="true"
      style={{
        width: '16px',
        height: '16px',
        borderRadius: '50%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: active || visited ? aboutTheme.gold : aboutTheme.bg,
        border: `2px solid ${active || visited ? aboutTheme.gold : aboutTheme.line}`,
        boxShadow: active ? `0 0 0 5px ${aboutTheme.goldSoft}` : 'none',
        transition: 'all 0.3s ease',
      }}
    >
      {!active && !visited && (
        <span
          style={{ width: '4px', height: '4px', borderRadius: '50%', background: aboutTheme.faint }}
        />
      )}
    </span>
    <span
      style={{
        fontSize: '0.66rem',
        fontWeight: active ? 800 : 600,
        letterSpacing: '0.06em',
        textTransform: 'uppercase',
        color: active ? aboutTheme.goldLabel : aboutTheme.faint,
        whiteSpace: 'nowrap',
        transition: 'color 0.3s ease',
      }}
    >
      {time}
    </span>
  </button>
);

// ── Interactive history of philanthropy ─────────────────────────────
export const PhilanthropyTimeline = () => {
  const [active, setActive] = useState(0);
  const reduce = useReducedMotion() ?? false;
  const era = PHILANTHROPY_ERAS[active];
  const progress = TOTAL > 1 ? active / (TOTAL - 1) : 0;

  const go = useCallback((next: number) => {
    setActive((prev) => {
      const clamped = Math.max(0, Math.min(TOTAL - 1, next));
      return clamped === prev ? prev : clamped;
    });
  }, []);

  const onKeyDown = useCallback(
    (e: KeyboardEvent<HTMLDivElement>) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        go(active + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        go(active - 1);
      } else if (e.key === 'Home') {
        e.preventDefault();
        go(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        go(TOTAL - 1);
      }
    },
    [active, go],
  );

  return (
    <section
      style={{
        padding: '6rem 1.5rem 7rem',
        borderTop: `1px solid ${aboutTheme.lineSoft}`,
      }}
    >
      <div style={{ maxWidth: '1000px', margin: '0 auto' }}>
        {/* Header */}
        <div style={{ textAlign: 'center', marginBottom: '3.5rem' }}>
          <div
            style={{
              fontSize: '0.65rem',
              fontWeight: 800,
              letterSpacing: '0.28em',
              color: aboutTheme.goldLabel,
              textTransform: 'uppercase',
              marginBottom: '1.25rem',
            }}
          >
            The history of philanthropy
          </div>
          <h2
            style={{
              fontSize: 'clamp(1.8rem, 3.6vw, 2.6rem)',
              fontWeight: 200,
              letterSpacing: '-0.02em',
              lineHeight: 1.18,
              color: aboutTheme.ink,
              marginBottom: '1rem',
            }}
          >
            How giving became organized.
          </h2>
          <p
            style={{
              fontSize: '1rem',
              color: aboutTheme.muted,
              lineHeight: 1.7,
              maxWidth: '560px',
              margin: '0 auto',
            }}
          >
            Select an era to walk through it. Each age widened who could give and sharpened how
            organizations turned that generosity into change.
          </p>
        </div>

        {/* Rail */}
        <div
          role="tablist"
          aria-label="Eras of philanthropy"
          onKeyDown={onKeyDown}
          style={{ position: 'relative', overflowX: 'auto', paddingBottom: '0.5rem' }}
        >
          <div style={{ position: 'relative', minWidth: '620px' }}>
            {/* Base line through the dot centers */}
            <span
              aria-hidden="true"
              style={{
                position: 'absolute',
                top: '7px',
                left: `${HALF_COL}%`,
                right: `${HALF_COL}%`,
                height: '2px',
                background: aboutTheme.line,
              }}
            />
            {/* Gold progress fill */}
            <motion.span
              aria-hidden="true"
              animate={{ width: `${progress * TRACK_SPAN}%` }}
              transition={{ duration: reduce ? 0 : 0.5, ease: 'easeInOut' }}
              style={{
                position: 'absolute',
                top: '7px',
                left: `${HALF_COL}%`,
                height: '2px',
                background: aboutTheme.gold,
              }}
            />
            {/* Nodes */}
            <div
              style={{
                position: 'relative',
                display: 'grid',
                gridTemplateColumns: `repeat(${TOTAL}, 1fr)`,
              }}
            >
              {PHILANTHROPY_ERAS.map((item, i) => (
                <RailNode
                  key={item.id}
                  index={i}
                  time={item.time}
                  active={i === active}
                  visited={i < active}
                  onSelect={go}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Stage */}
        <div style={{ marginTop: '3rem' }}>
          <AnimatePresence mode="wait">
            <TimelineStage
              key={era.id}
              era={era}
              index={active}
              total={TOTAL}
              reducedMotion={reduce}
            />
          </AnimatePresence>
        </div>

        {/* Prev / Next */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            gap: '1rem',
            marginTop: '1.5rem',
          }}
        >
          <StepButton
            direction="prev"
            disabled={active === 0}
            hint={active > 0 ? PHILANTHROPY_ERAS[active - 1].title : ''}
            onClick={() => go(active - 1)}
          />
          <StepButton
            direction="next"
            disabled={active === TOTAL - 1}
            hint={active < TOTAL - 1 ? PHILANTHROPY_ERAS[active + 1].title : ''}
            onClick={() => go(active + 1)}
          />
        </div>
      </div>
    </section>
  );
};

// ── Prev / Next control ─────────────────────────────────────────────
interface StepButtonProps {
  direction: 'prev' | 'next';
  disabled: boolean;
  hint: string;
  onClick: () => void;
}

const StepButton = ({ direction, disabled, hint, onClick }: StepButtonProps) => {
  const isNext = direction === 'next';
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={isNext ? 'Next era' : 'Previous era'}
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: isNext ? 'flex-end' : 'flex-start',
        gap: '0.25rem',
        padding: '0.75rem 1.1rem',
        background: aboutTheme.panel,
        border: `1px solid ${aboutTheme.line}`,
        borderRadius: '12px',
        cursor: disabled ? 'default' : 'pointer',
        opacity: disabled ? 0.4 : 1,
        textAlign: isNext ? 'right' : 'left',
        transition: 'opacity 0.2s ease',
        minWidth: '120px',
      }}
    >
      <span
        style={{
          fontSize: '0.6rem',
          fontWeight: 700,
          letterSpacing: '0.2em',
          textTransform: 'uppercase',
          color: aboutTheme.faint,
        }}
      >
        {isNext ? 'Next →' : '← Back'}
      </span>
      <span style={{ fontSize: '0.85rem', fontWeight: 600, color: aboutTheme.ink }}>
        {hint || (isNext ? 'The end' : 'The start')}
      </span>
    </button>
  );
};
