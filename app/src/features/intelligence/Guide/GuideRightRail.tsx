import { useEffect, useMemo, useState } from 'react';
import { sections, guideSidebarTop, guideSidebarHeight, type GuideStyles } from './constants';

/**
 * GuideRightRail — adaptive "On this page" index.
 *
 * Entries are derived from the blocks the active section actually renders
 * (ids set in GuideContent), a scroll-spy highlights the block in view, a
 * thin gold bar tracks reading progress, and the tail hands off to the next
 * section in the sidebar order. The BUILT ON card appears only alongside the
 * architecture section, where it belongs.
 */

interface GuideRightRailProps {
  displayData: any;
  styles: GuideStyles;
  showGuideRightRail: boolean;
  activeSection: string;
  onNavigateSection: (key: string) => void;
}

interface RailBlock {
  id: string;
  label: string;
}

const SECTION_ORDER: string[] = sections.flatMap((s) => s.items);

function blocksFor(displayData: any, activeSection: string): RailBlock[] {
  const blocks: RailBlock[] = [{ id: 'guide-top', label: 'Overview' }];
  if (displayData.interactiveSteps?.length) {
    blocks.push({ id: 'guide-steps', label: 'How to use it' });
  }
  if (displayData.capabilities) {
    blocks.push({ id: 'guide-capabilities', label: 'What Phil can do' });
  }
  if (displayData.subSections) {
    blocks.push({
      id: 'guide-subsections',
      label: activeSection === 'The Workspace' ? 'The tabs' : 'In detail',
    });
  }
  if (displayData.isSystemArchitecture) {
    blocks.push({ id: 'guide-architecture', label: 'The stack' });
  }
  blocks.push({ id: 'guide-facts', label: 'At a glance' });
  blocks.push({ id: 'guide-note', label: 'How we think' });
  return blocks;
}

const GuideRightRail = ({
  displayData,
  styles,
  showGuideRightRail,
  activeSection,
  onNavigateSection,
}: GuideRightRailProps) => {
  const blocks = useMemo(() => blocksFor(displayData, activeSection), [displayData, activeSection]);
  const [activeId, setActiveId] = useState<string>('guide-top');
  const [progress, setProgress] = useState(0);

  // Scroll-spy: the last block above the reading line (40% of the viewport)
  // is the one being read. Deterministic, so it can never miss a jump.
  useEffect(() => {
    let raf = 0;
    const compute = () => {
      raf = 0;
      const line = window.innerHeight * 0.4;
      let current = blocks[0]?.id ?? 'guide-top';
      for (const b of blocks) {
        const el = document.getElementById(b.id);
        if (el && el.getBoundingClientRect().top <= line) current = b.id;
      }
      setActiveId(current);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(compute);
    };
    compute();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [blocks, activeSection]);

  // Reading progress for the active section.
  useEffect(() => {
    const onScroll = () => {
      const doc = document.documentElement;
      const max = doc.scrollHeight - window.innerHeight;
      setProgress(max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [activeSection]);

  const nextSection =
    SECTION_ORDER[(SECTION_ORDER.indexOf(activeSection) + 1) % SECTION_ORDER.length];

  return (
    <div
      style={{
        width: '320px',
        padding: '1.25rem 2rem 2.5rem',
        height: guideSidebarHeight,
        position: 'fixed',
        top: guideSidebarTop,
        right: 0,
        borderLeft: `1px solid ${styles.border}`,
        background: styles.sidebarBg,
        zIndex: 9,
        display: showGuideRightRail ? 'block' : 'none',
        overflowY: 'auto',
        boxSizing: 'border-box',
      }}
    >
      <h3
        style={{
          fontSize: '0.7rem',
          color: styles.subtext,
          letterSpacing: '3px',
          margin: '0 0 0.8rem',
          fontWeight: '700',
          textTransform: 'uppercase',
        }}
      >
        On this page
      </h3>

      {/* Reading progress */}
      <div
        aria-hidden="true"
        style={{
          height: 3,
          borderRadius: 2,
          background: `${styles.accent}22`,
          marginBottom: '1.6rem',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            height: '100%',
            width: `${Math.round(progress * 100)}%`,
            background: styles.accent,
            borderRadius: 2,
            transition: 'width 0.15s linear',
          }}
        />
      </div>

      <nav aria-label="On this page">
        {blocks.map((block) => {
          const active = activeId === block.id;
          return (
            <button
              key={block.id}
              type="button"
              onClick={() =>
                document.getElementById(block.id)?.scrollIntoView({
                  behavior: 'smooth',
                  block: 'start',
                })
              }
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.8rem',
                width: '100%',
                textAlign: 'left',
                background: 'transparent',
                border: 'none',
                borderLeft: `2px solid ${active ? styles.accent : `${styles.accent}26`}`,
                padding: '0.85rem 0 0.85rem 1.2rem',
                fontSize: '0.8rem',
                fontFamily: 'inherit',
                letterSpacing: '0.5px',
                cursor: 'pointer',
                color: active ? styles.text : styles.subtext,
                fontWeight: active ? 700 : 500,
                transition: 'color 0.2s, border-color 0.2s, transform 0.2s',
                transform: active ? 'translateX(3px)' : 'none',
              }}
            >
              <span
                aria-hidden="true"
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: '50%',
                  background: styles.accent,
                  opacity: active ? 1 : 0.35,
                  flexShrink: 0,
                  transition: 'opacity 0.2s',
                }}
              />
              {block.label}
            </button>
          );
        })}
      </nav>

      {displayData.isSystemArchitecture ? (
        <div
          style={{
            marginTop: '2.5rem',
            padding: '1.5rem',
            background: styles.codeBg,
            border: `1px solid ${styles.border}`,
            borderRadius: '14px',
            fontSize: '0.7rem',
            color: styles.text,
            lineHeight: 1.6,
          }}
        >
          <div style={{ color: styles.accent, fontWeight: '700', marginBottom: '0.8rem' }}>
            BUILT ON
          </div>
          React 18 &middot; Supabase &middot; Frontier model APIs &middot; Stripe &middot; Mapbox GL
        </div>
      ) : null}

      {nextSection && nextSection !== activeSection ? (
        <button
          type="button"
          onClick={() => onNavigateSection(nextSection)}
          style={{
            marginTop: '2.5rem',
            width: '100%',
            textAlign: 'left',
            padding: '1.1rem 1.25rem',
            background: styles.codeBg,
            border: `1px solid ${styles.border}`,
            borderRadius: '14px',
            cursor: 'pointer',
            fontFamily: 'inherit',
            transition: 'border-color 0.2s',
          }}
        >
          <div
            style={{
              fontSize: '0.6rem',
              fontWeight: 800,
              letterSpacing: '2px',
              color: styles.subtext,
              marginBottom: '0.4rem',
              textTransform: 'uppercase',
            }}
          >
            Up next
          </div>
          <div style={{ fontSize: '0.85rem', fontWeight: 700, color: styles.accent }}>
            {nextSection} &rarr;
          </div>
        </button>
      ) : null}
    </div>
  );
};

export default GuideRightRail;
