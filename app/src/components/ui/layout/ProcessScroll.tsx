import React, { useRef } from 'react';
import { motion, useScroll, useSpring } from 'framer-motion';
import { FaLightbulb, FaVideo, FaFilm, FaMagic } from 'react-icons/fa';

const ProcessScroll = () => {
  const containerRef = useRef(null);
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ['start center', 'end 80%'], // Starts filling when container hits center, finishes near the end
  });

  // Smooth out the progress
  const scaleY = useSpring(scrollYProgress, {
    stiffness: 80,
    damping: 25,
    restDelta: 0.001,
  });

  const steps = [
    {
      title: 'Discovery',
      subtitle: 'The Spark',
      description:
        'We dive deep into your mission. Through strategy sessions and audience analysis, we find the core truth that will resonate most with your community.',
      icon: <FaLightbulb />,
      color: '#D4C5A9',
    },
    {
      title: 'Production',
      subtitle: 'The Capture',
      description:
        'Our diverse, unobtrusive crews capture authentic moments. We focus on authentic visual beauty and human connection, ensuring your subjects feel honored, not exploited.',
      icon: <FaVideo />,
      color: '#C7CEEA', // Pastel Blue-ish
    },
    {
      title: 'Post-Production',
      subtitle: 'The Craft',
      description:
        'This is where the story is sculpted. We weave interviews, visuals, and sound into an emotional journey. Multiple feedback rounds ensure it aligns with your voice.',
      icon: <FaFilm />,
      color: '#FFB7B2', // Pastel Red
    },
    {
      title: 'Impact',
      subtitle: 'The Shine',
      description:
        "We don't just hand over a file. We help you launch. From social media micro-cuts to gala premieres, we ensure your story moves people to action.",
      icon: <FaMagic />,
      color: '#B5EAD7', // Pastel Green
    },
  ];

  return (
    <div ref={containerRef} style={{ position: 'relative', padding: '4rem 0' }}>
      {/* The "Thread of Light" Beam */}
      <div
        style={{
          position: 'absolute',
          left: '50px', // Align with icons
          top: 0,
          bottom: 0,
          width: '2px', // Sharper line
          background: 'rgba(212, 175, 55, 0.1)', // Faint background track
          zIndex: 0,
        }}
      >
        <motion.div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            transformOrigin: 'top',
            scaleY: scaleY, // The beam grows with scroll
            height: '100%',
            background:
              'linear-gradient(180deg, rgba(212, 175, 55, 0) 0%, #D4AF37 50%, #D4AF37 100%)',
            boxShadow: '0 0 25px rgba(212, 175, 55, 0.5)', // Enhanced liquid glow
          }}
        />
      </div>

      {/* Process Steps */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8rem' }}>
        {steps.map((step, index) => (
          <StepItem key={index} step={step} index={index} />
        ))}
      </div>
    </div>
  );
};

const StepItem = ({ step, index }) => {
  return (
    <motion.div
      initial={{ opacity: 0, x: -20 }}
      whileInView={{ opacity: 1, x: 0 }}
      viewport={{ once: true, margin: '-100px' }}
      transition={{ duration: 0.6, delay: 0.2 }}
      style={{
        display: 'flex',
        alignItems: 'flex-start',
        gap: '4rem',
        position: 'relative',
        zIndex: 1,
      }}
    >
      {/* Icon / Node */}
      <div
        style={{
          flexShrink: 0,
          width: '100px',
          display: 'flex',
          justifyContent: 'center',
        }}
      >
        <motion.div
          whileHover={{ scale: 1.2, rotate: 10 }}
          style={{
            width: '60px',
            height: '60px',
            borderRadius: '50%',
            background: 'rgba(212, 175, 55, 0.1)',
            border: `2px solid #D4AF37`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '1.5rem',
            color: '#D4AF37',
            boxShadow: '0 0 20px rgba(212, 175, 55, 0.2)',
            cursor: 'default',
            backdropFilter: 'blur(5px)',
          }}
        >
          {step.icon}
        </motion.div>
      </div>

      {/* Content Card - Liquid Glass */}
      <div
        style={{
          background: 'var(--glass-bg)',
          backdropFilter: 'blur(20px)',
          WebkitBackdropFilter: 'blur(20px)',
          padding: '2.5rem',
          borderRadius: '4px', // Harder, more tactical edges
          border: '1px solid var(--glass-border)',
          borderTop: '1px solid var(--accent-gold)',
          boxShadow: '0 20px 50px rgba(0,0,0,0.2)',
          maxWidth: '600px',
          textAlign: 'left',
        }}
      >
        <h4
          style={{
            margin: 0,
            textTransform: 'uppercase',
            fontSize: '0.75rem',
            letterSpacing: '3px',
            color: 'var(--text-muted)',
            marginBottom: '0.8rem',
            fontFamily: '"Manrope", sans-serif',
            fontWeight: 'bold',
          }}
        >
          PHASE 0{index + 1} // {step.subtitle}
        </h4>
        <h3
          style={{
            margin: '0 0 1.2rem 0',
            fontSize: '1.8rem',
            fontFamily: '"Manrope", sans-serif',
            color: 'var(--text-primary)',
            textTransform: 'uppercase',
            letterSpacing: '2px',
            fontWeight: '900',
          }}
        >
          {step.title}
        </h3>
        <p
          style={{
            margin: 0,
            fontSize: '1rem',
            lineHeight: '1.8',
            color: 'var(--text-muted)',
            fontFamily: '"Manrope", sans-serif',
            letterSpacing: '0.5px',
          }}
        >
          {step.description}
        </p>
      </div>
    </motion.div>
  );
};

export default ProcessScroll;
