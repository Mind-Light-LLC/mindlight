/**
 * Interactive data pipeline visualization — auto-advancing 6-step process.
 */
import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence, useInView } from 'framer-motion';
import { FaSync, FaMagic } from 'react-icons/fa';
import { PIPELINE_STEPS } from './pipelineSteps';

const DataPipelineInteractive = () => {
  const [activeStep, setActiveStep] = useState(0);
  const [hoveredStep, setHoveredStep] = useState(null);
  const [isAutoPlaying, setIsAutoPlaying] = useState(true);
  const containerRef = useRef(null);
  const isInView = useInView(containerRef, { once: false, margin: '-100px' });

  useEffect(() => {
    if (!isAutoPlaying || !isInView) return undefined;
    const interval = setInterval(
      () => setActiveStep((prev) => (prev + 1) % PIPELINE_STEPS.length),
      3000,
    );
    return () => clearInterval(interval);
  }, [isAutoPlaying, isInView]);

  useEffect(() => {
    if (hoveredStep !== null) {
      setIsAutoPlaying(false);
      setActiveStep(hoveredStep);
      return undefined;
    } else {
      const timeout = setTimeout(() => setIsAutoPlaying(true), 2000);
      return () => clearTimeout(timeout);
    }
  }, [hoveredStep]);

  const displayed = hoveredStep !== null ? hoveredStep : activeStep;

  return (
    <motion.div
      ref={containerRef}
      initial={{ opacity: 0, y: 30 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.6 }}
      style={{
        background: 'rgba(255,255,255,0.02)',
        border: '1px solid rgba(255,255,255,0.08)',
        borderRadius: '24px',
        padding: 'clamp(1.5rem, 3vw, 2.5rem)',
        marginBottom: '4rem',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          position: 'absolute',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          width: '200px',
          height: '200px',
          background: `radial-gradient(circle, ${PIPELINE_STEPS[displayed].color}10 0%, transparent 60%)`,
          pointerEvents: 'none',
          opacity: 0.5,
        }}
      />

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '2rem',
          position: 'relative',
          zIndex: 1,
        }}
      >
        <h3
          style={{
            fontSize: '1.1rem',
            fontWeight: 'bold',
            display: 'flex',
            alignItems: 'center',
            gap: '0.75rem',
            margin: 0,
          }}
        >
          <FaSync color="#D4AF37" style={{ opacity: isAutoPlaying ? 1 : 0.5 }} /> Data Pipeline
        </h3>
        <div
          style={{
            fontSize: '0.65rem',
            letterSpacing: '1.5px',
            color: '#888',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
          }}
        >
          <span
            style={{
              width: '6px',
              height: '6px',
              borderRadius: '50%',
              background: '#4CAF50',
              animation: 'pulse 2s infinite',
            }}
          />
          LIVE PROCESSING
        </div>
      </div>

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          position: 'relative',
          zIndex: 1,
          gap: '0.5rem',
        }}
      >
        {PIPELINE_STEPS.map((item, idx) => {
          const isActive = displayed === idx;
          const isPast = displayed > idx;
          const Icon = item.icon;
          return (
            <motion.div
              key={idx}
              onMouseEnter={() => setHoveredStep(idx)}
              onMouseLeave={() => setHoveredStep(null)}
              onClick={() => {
                setActiveStep(idx);
                setIsAutoPlaying(false);
              }}
              style={{ flex: 1, textAlign: 'center', cursor: 'pointer', position: 'relative' }}
            >
              {idx < PIPELINE_STEPS.length - 1 && (
                <div
                  style={{
                    position: 'absolute',
                    top: '24px',
                    left: '50%',
                    width: '100%',
                    height: '2px',
                    background: 'rgba(255,255,255,0.1)',
                    zIndex: 0,
                  }}
                >
                  <motion.div
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: isPast || isActive ? 1 : 0 }}
                    transition={{ duration: 0.5 }}
                    style={{
                      height: '100%',
                      background: `linear-gradient(90deg, ${item.color}, ${PIPELINE_STEPS[idx + 1].color})`,
                      transformOrigin: 'left',
                    }}
                  />
                </div>
              )}
              <motion.div
                animate={{
                  scale: isActive ? 1.15 : 1,
                  boxShadow: isActive ? `0 0 25px ${item.color}60` : 'none',
                }}
                whileHover={{ scale: 1.2 }}
                style={{
                  width: '48px',
                  height: '48px',
                  borderRadius: '50%',
                  background: isActive
                    ? `linear-gradient(135deg, ${item.color}, ${item.color}CC)`
                    : isPast
                      ? `${item.color}50`
                      : 'rgba(255,255,255,0.05)',
                  border: `2px solid ${isActive || isPast ? item.color : 'rgba(255,255,255,0.1)'}`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 1rem',
                  position: 'relative',
                  zIndex: 1,
                }}
              >
                <Icon size={18} color={isActive || isPast ? '#1A1211' : 'rgba(255,255,255,0.4)'} />
              </motion.div>
              <motion.div
                animate={{ color: isActive ? item.color : 'rgba(255,255,255,0.5)' }}
                style={{
                  fontSize: '0.65rem',
                  letterSpacing: '1.5px',
                  fontWeight: 'bold',
                  marginBottom: '0.25rem',
                }}
              >
                {item.title}
              </motion.div>
              <div style={{ fontSize: '0.6rem', color: 'rgba(245,239,224,0.4)', lineHeight: 1.4 }}>
                {item.desc}
              </div>
            </motion.div>
          );
        })}
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={displayed}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          style={{
            marginTop: '2rem',
            background: `linear-gradient(135deg, ${PIPELINE_STEPS[displayed].color}10, rgba(255,255,255,0.02))`,
            border: `1px solid ${PIPELINE_STEPS[displayed].color}30`,
            borderRadius: '16px',
            padding: '1.5rem',
            position: 'relative',
            overflow: 'hidden',
            zIndex: 1,
          }}
        >
          <div
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              height: '2px',
              background: `linear-gradient(90deg, transparent, ${PIPELINE_STEPS[displayed].color}, transparent)`,
            }}
          />
          <div style={{ display: 'flex', gap: '1.5rem', alignItems: 'flex-start' }}>
            <div
              style={{
                width: '60px',
                height: '60px',
                borderRadius: '16px',
                background: `${PIPELINE_STEPS[displayed].color}20`,
                border: `1px solid ${PIPELINE_STEPS[displayed].color}40`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              {React.createElement(PIPELINE_STEPS[displayed].icon, {
                size: 24,
                color: PIPELINE_STEPS[displayed].color,
              })}
            </div>
            <div style={{ flex: 1 }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '1rem',
                  marginBottom: '0.75rem',
                }}
              >
                <h4
                  style={{
                    margin: 0,
                    fontSize: '1rem',
                    fontWeight: 'bold',
                    color: PIPELINE_STEPS[displayed].color,
                  }}
                >
                  {PIPELINE_STEPS[displayed].step}: {PIPELINE_STEPS[displayed].title}
                </h4>
                <span
                  style={{
                    fontWeight: '900',
                    letterSpacing: '1px',
                    color: '#888',
                    background: 'rgba(255,255,255,0.05)',
                    padding: '0.25rem 0.75rem',
                    borderRadius: '20px',
                  }}
                >
                  {PIPELINE_STEPS[displayed].duration}
                </span>
              </div>
              <p
                style={{
                  margin: 0,
                  fontSize: '0.85rem',
                  color: 'rgba(245,239,224,0.7)',
                  lineHeight: 1.7,
                }}
              >
                {PIPELINE_STEPS[displayed].details}
              </p>
              <div
                style={{
                  marginTop: '1rem',
                  fontSize: '0.65rem',
                  letterSpacing: '1px',
                  color: PIPELINE_STEPS[displayed].color,
                  fontWeight: 'bold',
                }}
              >
                ⚡ {PIPELINE_STEPS[displayed].stats}
              </div>
            </div>
          </div>
        </motion.div>
      </AnimatePresence>

      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.5 }}
        style={{
          marginTop: '1.5rem',
          textAlign: 'center',
          padding: '1rem',
          background: 'rgba(255,255,255,0.03)',
          borderRadius: '12px',
          border: '1px solid rgba(255,255,255,0.05)',
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          gap: '0.75rem',
          position: 'relative',
          zIndex: 1,
        }}
      >
        <FaMagic color="#D4AF37" size={16} />
        <span style={{ fontSize: '0.9rem', color: 'rgba(245,239,224,0.8)' }}>
          Total Processing Time Per Nonprofit:{' '}
          <strong style={{ color: '#fff', fontSize: '1rem' }}>~1.2 seconds</strong>
        </span>
      </motion.div>

      <style>{`@keyframes pulse { 0%, 100% { opacity: 1; transform: scale(1); } 50% { opacity: 0.5; transform: scale(1.2); } }`}</style>
    </motion.div>
  );
};

export default DataPipelineInteractive;
