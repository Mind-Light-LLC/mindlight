import { motion, AnimatePresence } from 'framer-motion';
import { FaRocket, FaDatabase, FaChevronRight, FaServer, FaLayerGroup } from 'react-icons/fa';
import { type GuideStyles } from './constants';

interface GuideArchitectureProps {
  displayData: any;
  styles: GuideStyles;
  selectedLayer: string | null;
  setSelectedLayer: (id: string | null) => void;
}

const GuideArchitecture = ({
  displayData,
  styles,
  selectedLayer,
  setSelectedLayer,
}: GuideArchitectureProps) => {
  return (
    <div style={{ marginBottom: '6rem' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        {displayData.layers.map((layer, idx) => (
          <motion.div
            key={layer.id}
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: idx * 0.15 }}
            onClick={() => setSelectedLayer(selectedLayer === layer.id ? null : layer.id)}
            style={{
              padding: '2rem',
              background: styles.cardBg,
              border: `1px solid ${selectedLayer === layer.id ? styles.accent : styles.border}`,
              borderRadius: '4px',
              cursor: 'pointer',
              transition: 'all 0.3s ease',
              position: 'relative',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '2rem' }}>
              <div
                style={{
                  width: '50px',
                  height: '50px',
                  borderRadius: '50%',
                  border: `2px solid ${selectedLayer === layer.id ? styles.accent : styles.border}`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: selectedLayer === layer.id ? styles.accent : styles.subtext,
                  boxShadow: selectedLayer === layer.id ? `0 0 20px ${styles.accent}44` : 'none',
                }}
              >
                {idx === 0 && <FaLayerGroup size={20} />}
                {idx === 1 && <FaRocket size={20} />}
                {idx === 2 && <FaServer size={20} />}
                {idx === 3 && <FaDatabase size={20} />}
              </div>
              <div style={{ flex: 1 }}>
                <div
                  style={{
                    fontSize: '0.7rem',
                    color: styles.accent,
                    letterSpacing: '2px',
                    fontWeight: '700',
                    marginBottom: '0.4rem',
                    textTransform: 'uppercase',
                  }}
                >
                  Level 0{idx + 1}
                </div>
                <div style={{ fontSize: '1.2rem', fontWeight: '700' }}>{layer.title}</div>
              </div>
              <FaChevronRight
                size={12}
                style={{
                  transform: selectedLayer === layer.id ? 'rotate(90deg)' : 'rotate(0deg)',
                  transition: 'transform 0.3s ease',
                }}
              />
            </div>

            <AnimatePresence>
              {selectedLayer === layer.id && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  style={{ overflow: 'hidden' }}
                >
                  <div
                    style={{
                      marginTop: '2rem',
                      paddingTop: '2rem',
                      borderTop: `1px solid ${styles.border}`,
                    }}
                  >
                    <div style={{ marginBottom: '1.5rem' }}>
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
                        Technical Stack
                      </div>
                      <div style={{ display: 'flex', gap: '0.8rem', flexWrap: 'wrap' }}>
                        {layer.tech.map((t) => (
                          <span
                            key={t}
                            style={{
                              padding: '6px 12px',
                              background: styles.codeBg,
                              color: styles.accent,
                              fontSize: '0.75rem',
                              fontWeight: '700',
                              borderRadius: '4px',
                            }}
                          >
                            {t}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div>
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
                        Philosophy behind the build
                      </div>
                      <p
                        style={{
                          fontSize: '0.95rem',
                          color: styles.subtext,
                          lineHeight: 1.6,
                        }}
                      >
                        {layer.rationale}
                      </p>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        ))}
      </div>
    </div>
  );
};

export default GuideArchitecture;
