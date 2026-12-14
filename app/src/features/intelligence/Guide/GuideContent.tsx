import { motion, AnimatePresence } from 'framer-motion';
import { FaRocket, FaLightbulb } from 'react-icons/fa';
import { IconMap, guideMainPaddingTop, type GuideStyles } from './constants';
import GuideSubSections from './GuideSubSections';
import GuideArchitecture from './GuideArchitecture';
import GuideCapabilityGallery from './capabilities/GuideCapabilityGallery';
import { mediaBelow } from '@styles/breakpoints';

/**
 * Balanced rows for card grids: never leave an orphan on the last row.
 * 3 or fewer -> one row; multiples of 3 -> threes; 4 -> 2x2; even -> threes
 * fall back to twos; odd remainders prefer threes (5 -> 3+2).
 */
function balancedColumns(count: number): number {
  if (count <= 3) return Math.max(count, 1);
  if (count === 4) return 2;
  return count % 3 === 0 || count % 3 === 2 ? 3 : 2;
}

interface GuideContentProps {
  displayData: any;
  styles: GuideStyles;
  isMobile: boolean;
  isCompact: boolean;
  showGuideRightRail: boolean;
  config: any;
  activeSection: string;
  activeSubSection: string | null;
  setActiveSubSection: (id: string | null) => void;
  selectedLayer: string | null;
  setSelectedLayer: (id: string | null) => void;
  isDark: boolean;
}

const GuideContent = ({
  displayData,
  styles,
  isMobile,
  isCompact,
  showGuideRightRail,
  config,
  activeSection,
  activeSubSection,
  setActiveSubSection,
  selectedLayer,
  setSelectedLayer,
  isDark,
}: GuideContentProps) => {
  return (
    /* Documentation Viewport */
    <div
      style={{
        marginLeft: isMobile ? '0' : '320px',
        marginRight: showGuideRightRail ? '320px' : '0',
        flex: 1,
        minWidth: 0,
        maxWidth: '100%',
        boxSizing: 'border-box',
        padding:
          config.padding ||
          (isMobile
            ? '3rem 1.5rem'
            : isCompact
              ? 'clamp(2rem, 4vw, 3rem) clamp(1rem, 3vw, 1.75rem)'
              : '5rem 6rem'),
        paddingTop: guideMainPaddingTop,
      }}
    >
      <style>{`
        @media ${mediaBelow('md')} {
          .guide-steps-grid { grid-template-columns: 1fr !important; }
        }
      `}</style>
      <AnimatePresence mode="wait">
        <motion.div
          key={activeSection}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.3 }}
          style={{ maxWidth: '880px', margin: '0 auto' }}
        >
          <div id="guide-top" style={{ marginBottom: '4rem', scrollMarginTop: '120px' }}>
            <h1
              style={{
                fontSize: '2.8rem',
                fontWeight: '700',
                marginBottom: '1rem',
                letterSpacing: '-1px',
                color: styles.text,
                textTransform: 'uppercase',
              }}
            >
              {displayData.title}
            </h1>
            <div
              style={{
                fontSize: '1.1rem',
                color: styles.accent,
                marginBottom: '2.5rem',
                fontWeight: '700',
              }}
            >
              {displayData.subtitle}
            </div>
            {displayData.description.split('\n\n').map((para, i) => (
              <p
                key={i}
                style={{
                  fontSize: '1.1rem',
                  color: styles.subtext,
                  lineHeight: 1.8,
                  maxWidth: '900px',
                  marginBottom: '1.5rem',
                }}
              >
                {para}
              </p>
            ))}
          </div>

          {/* Interactive Explainer Steps */}
          {displayData.interactiveSteps && displayData.interactiveSteps.length > 0 && (
            <div id="guide-steps" style={{ marginBottom: '5rem', scrollMarginTop: '120px' }}>
              <h2
                style={{
                  fontSize: '1.2rem',
                  fontWeight: '700',
                  marginBottom: '2.5rem',
                  letterSpacing: '2px',
                  color: styles.text,
                }}
              >
                HOW TO USE MIND LIGHT
              </h2>
              <div
                className="guide-steps-grid"
                style={{
                  display: 'grid',
                  // Balanced rows, never an orphan: 4 steps -> 2x2, 6 -> 3x3.
                  gridTemplateColumns: `repeat(${balancedColumns(displayData.interactiveSteps.length)}, minmax(0, 1fr))`,
                  gap: '2rem',
                }}
              >
                {displayData.interactiveSteps.map((step, idx) => {
                  const StepIcon = IconMap[step.icon] || FaRocket;
                  return (
                    <motion.div
                      key={idx}
                      whileHover={{
                        y: -8,
                        boxShadow: `0 0 30px rgba(212, 175, 55, 0.25)`,
                        borderColor: `rgba(212, 175, 55, 0.4)`,
                      }}
                      style={{
                        padding: '2.5rem',
                        background: styles.cardBg,
                        border: `1px solid ${styles.border}`,
                        borderRadius: '14px',
                        position: 'relative',
                        overflow: 'hidden',
                        transition: 'all 0.4s cubic-bezier(0.16, 1, 0.3, 1)',
                      }}
                    >
                      <div style={{ color: styles.accent, marginBottom: '1.5rem' }}>
                        <StepIcon size={24} />
                      </div>
                      <div
                        style={{
                          fontSize: '0.65rem',
                          fontWeight: '700',
                          color: styles.accent,
                          marginBottom: '1rem',
                          letterSpacing: '3px',
                          opacity: 0.8,
                        }}
                      >
                        STEP 0{idx + 1}
                      </div>
                      <div style={{ fontSize: '1.2rem', fontWeight: '700', marginBottom: '1rem' }}>
                        {step.title.toUpperCase()}
                      </div>
                      <p style={{ fontSize: '0.9rem', color: styles.subtext, lineHeight: 1.6 }}>
                        {step.desc}
                      </p>
                    </motion.div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Use-case gallery, grouped by workspace item; a card opens its walkthrough. */}
          {displayData.capabilities && (
            <div id="guide-capabilities" style={{ scrollMarginTop: '120px' }}>
              <GuideCapabilityGallery capabilities={displayData.capabilities} styles={styles} />
            </div>
          )}

          {/* Sub-Sections Accordion */}
          {displayData.subSections && (
            <div id="guide-subsections" style={{ scrollMarginTop: '120px' }}>
              <GuideSubSections
                displayData={displayData}
                styles={styles}
                activeSubSection={activeSubSection}
                setActiveSubSection={setActiveSubSection}
              />
            </div>
          )}
          {/* System Architecture Visualization */}
          {displayData.isSystemArchitecture && (
            <div id="guide-architecture" style={{ scrollMarginTop: '120px' }}>
              <GuideArchitecture
                displayData={displayData}
                styles={styles}
                selectedLayer={selectedLayer}
                setSelectedLayer={setSelectedLayer}
              />
            </div>
          )}

          {/* Property Matrix */}
          <div
            id="guide-facts"
            style={{
              scrollMarginTop: '120px',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 10.5rem), 1fr))',
              gap: 'clamp(0.75rem, 2vw, 1.5rem)',
              marginBottom: '5rem',
            }}
          >
            {Object.entries(displayData.metadata).map(([key, val]) => (
              <div
                key={key}
                style={{
                  padding: '1.5rem',
                  background: styles.codeBg,
                  border: `1px solid ${styles.border}`,
                  borderRadius: '14px',
                }}
              >
                <div
                  style={{
                    fontSize: '0.65rem',
                    color: styles.subtext,
                    letterSpacing: '1px',
                    marginBottom: '0.8rem',
                    fontWeight: '700',
                    textTransform: 'uppercase',
                  }}
                >
                  {key}
                </div>
                <div style={{ fontSize: '0.9rem', fontWeight: '700', color: styles.text }}>
                  {String(val)}
                </div>
              </div>
            ))}
          </div>

          {/* Stewardship Note */}
          <div
            id="guide-note"
            style={{
              scrollMarginTop: '120px',
              padding: '3rem',
              background: isDark ? 'rgba(212, 175, 55, 0.03)' : '#FFF',
              borderRadius: '14px',
              border: `1px solid ${styles.accent}33`,
              position: 'relative',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '1rem',
                color: styles.accent,
                marginBottom: '2rem',
              }}
            >
              <FaLightbulb size={20} />
              <span style={{ fontWeight: '700', fontSize: '1rem', letterSpacing: '2px' }}>
                HOW WE THINK ABOUT THIS
              </span>
            </div>
            <p
              style={{
                fontSize: '1rem',
                color: styles.subtext,
                lineHeight: 1.8,
                maxWidth: '800px',
              }}
            >
              Nonprofits deserve tools as good as what for-profit companies get. The sector has been
              underserved by technology for decades: fragmented systems, high fees, and no data
              portability. We are building the infrastructure layer that fixes that. If you find
              something that does not work or could be better, tell us at hello@mindlight.studio.
            </p>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
};

export default GuideContent;
