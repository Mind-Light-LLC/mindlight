import { motion, AnimatePresence } from 'framer-motion';
import { FaRocket, FaChevronDown } from 'react-icons/fa';
import { IconMap, type GuideStyles } from './constants';

interface GuideSubSectionsProps {
  displayData: any;
  styles: GuideStyles;
  activeSubSection: string | null;
  setActiveSubSection: (id: string | null) => void;
}

const GuideSubSections = ({
  displayData,
  styles,
  activeSubSection,
  setActiveSubSection,
}: GuideSubSectionsProps) => {
  return (
    <div style={{ marginBottom: '5rem' }}>
      <h2
        style={{
          fontSize: '1.2rem',
          fontWeight: '700',
          marginBottom: '2.5rem',
          letterSpacing: '2px',
          color: styles.text,
        }}
      >
        CORE MODULES & DOCUMENTATION
      </h2>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        {displayData.subSections.map((sub, _idx) => {
          const SubIcon = IconMap[sub.icon] || FaRocket;
          const isActive = activeSubSection === sub.id;

          return (
            <div
              key={sub.id}
              style={{
                border: `1px solid ${isActive ? styles.accent : styles.border}`,
                borderRadius: '4px',
                background: isActive ? 'rgba(212, 175, 55, 0.02)' : styles.cardBg,
                overflow: 'hidden',
                transition: 'all 0.3s ease',
              }}
            >
              <div
                onClick={() => setActiveSubSection(isActive ? null : sub.id)}
                style={{
                  padding: '1.5rem 2rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  cursor: 'pointer',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem' }}>
                  <div style={{ color: isActive ? styles.accent : styles.subtext }}>
                    <SubIcon size={20} />
                  </div>
                  <span
                    style={{
                      fontSize: '1.1rem',
                      fontWeight: '700',
                      color: isActive ? styles.accent : styles.text,
                    }}
                  >
                    {sub.title.toUpperCase()}
                  </span>
                </div>
                <motion.div animate={{ rotate: isActive ? 180 : 0 }} transition={{ duration: 0.3 }}>
                  <FaChevronDown
                    size={14}
                    style={{ color: isActive ? styles.accent : styles.subtext }}
                  />
                </motion.div>
              </div>

              <AnimatePresence>
                {isActive && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.3 }}
                  >
                    <div style={{ padding: '0 2rem 2rem 5rem' }}>
                      <p
                        style={{
                          fontSize: '1rem',
                          color: styles.subtext,
                          lineHeight: 1.6,
                          marginBottom: sub.isTutorial ? '2rem' : 0,
                        }}
                      >
                        {sub.desc}
                      </p>

                      {/* Tutorial Steps */}
                      {sub.isTutorial && sub.tutorialSteps && (
                        <div
                          style={{
                            marginTop: '2.5rem',
                            padding: '2rem',
                            background: styles.codeBg,
                            borderRadius: '4px',
                            border: `1px solid ${styles.border}`,
                          }}
                        >
                          <div
                            style={{
                              fontSize: '0.7rem',
                              color: styles.accent,
                              letterSpacing: '2px',
                              fontWeight: '700',
                              marginBottom: '2rem',
                              textTransform: 'uppercase',
                            }}
                          >
                            Feature Tutorial: How to Execute
                          </div>
                          <div
                            style={{
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '1rem',
                            }}
                          >
                            {sub.tutorialSteps.map((step, sIdx) => {
                              const StepIcon = IconMap[step.icon] || FaRocket;
                              return (
                                <motion.div
                                  key={sIdx}
                                  whileHover={{
                                    x: 10,
                                    background: 'rgba(212, 175, 55, 0.03)',
                                  }}
                                  style={{
                                    display: 'flex',
                                    gap: '2rem',
                                    padding: '1.5rem',
                                    borderRadius: '4px',
                                    transition: 'all 0.3s ease',
                                    borderLeft: '2px solid transparent',
                                  }}
                                >
                                  <div
                                    style={{
                                      width: '40px',
                                      height: '40px',
                                      borderRadius: '50%',
                                      background: isActive ? styles.accent : styles.subtext,
                                      color: '#000',
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      fontSize: '0.9rem',
                                      fontWeight: '900',
                                      flexShrink: 0,
                                      boxShadow: isActive ? `0 0 15px ${styles.accent}44` : 'none',
                                    }}
                                  >
                                    {sIdx + 1}
                                  </div>
                                  <div style={{ flex: 1 }}>
                                    <div
                                      style={{
                                        fontSize: '1.1rem',
                                        fontWeight: '800',
                                        marginBottom: '0.6rem',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '1rem',
                                        color: styles.text,
                                      }}
                                    >
                                      <StepIcon size={16} style={{ color: styles.accent }} />
                                      {step.title.toUpperCase()}
                                    </div>
                                    <p
                                      style={{
                                        fontSize: '0.95rem',
                                        color: styles.subtext,
                                        lineHeight: 1.6,
                                      }}
                                    >
                                      {step.desc}
                                    </p>
                                  </div>
                                </motion.div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default GuideSubSections;
