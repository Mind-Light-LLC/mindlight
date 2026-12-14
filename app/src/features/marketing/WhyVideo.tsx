import React, { useEffect } from 'react';
import ProcessScroll from '@components/ui/layout/ProcessScroll';
import { useNavigate } from 'react-router';
import Navbar from '@components/ui/layout/Navbar';
import { motion } from 'framer-motion';

const Services = () => {
  const navigate = useNavigate();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const _services = [
    {
      title: 'Documentary Production',
      content: (
        <p>
          Full-scale documentary production telling the untold stories of your impact. From concept
          to final cut, we handle everything with a comprehensive visual approach that honors your
          subjects.
        </p>
      ),
    },
    {
      title: 'Campaign Strategy',
      content: (
        <p>
          We don&apos;t just make videos; we build movements. We help you design a rollout strategy
          that ensures your content reaches the right audience and drives tangible action.
        </p>
      ),
    },
    {
      title: 'Social Media Micro-Content',
      content: (
        <p>
          In the age of attention economy, we create bite-sized, high-impact reels and shorts
          derived from larger projects to keep your community engaged daily.
        </p>
      ),
    },
    {
      title: 'Impact Reporting',
      content: (
        <p>
          Turn your annual report into a visual journey. We visualize your data and success stories
          into compelling video narratives that donors actually want to watch.
        </p>
      ),
    },
    {
      title: 'Event Coverage',
      content: (
        <p>
          Capture the energy of your galas, fundraisers, and community events. We create highlight
          reels that serve as powerful FOMO-inducing marketing for next year.
        </p>
      ),
    },
  ];

  return (
    <div
      className="services-page"
      style={{
        minHeight: '100vh',
        background: '#0a0808', // Dark background
        position: 'relative',
        color: '#F5EFE0',
      }}
    >
      <div style={{ position: 'relative', zIndex: 2 }}>
        <Navbar />

        <div
          className="container"
          style={{ maxWidth: '1000px', margin: '0 auto', padding: '12rem 2rem 4rem 2rem' }}
        >
          <motion.div
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.1 }}
            style={{ marginBottom: '4rem', textAlign: 'center' }}
          >
            <h1
              style={{
                fontSize: '3.5rem',
                marginBottom: '1rem',
                fontFamily: '"Manrope", sans-serif',
                color: '#D4AF37', // Gold
                textTransform: 'uppercase',
                letterSpacing: '4px',
              }}
            >
              Our Services
            </h1>
            <div
              style={{
                width: '60px',
                height: '2px',
                background: '#D4AF37',
                margin: '1rem auto 2rem',
              }}
            />
            <p
              style={{
                fontSize: '1.2rem',
                color: '#A08E81',
                maxWidth: '600px',
                margin: '0 auto',
                fontWeight: '500',
                fontFamily: '"Manrope", sans-serif',
                letterSpacing: '1px',
              }}
            >
              Amplifying the voice of those doing good through world-class storytelling.
            </p>
          </motion.div>

          <motion.div
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.3 }}
            style={{ position: 'relative' }} // Container for the connector
          >
            {/* Custom styling wrapper for Process Scroll */}
            <div className="process-scroll-wrapper">
              <ProcessScroll />
            </div>

            {/* Visual Connector to the CTA */}
            <div
              style={{
                width: '1px',
                height: '5rem',
                background: 'linear-gradient(180deg, #D4AF37 0%, rgba(212, 175, 55, 0) 100%)',
                margin: '0 auto',
                opacity: 0.5,
              }}
            />
          </motion.div>

          <div style={{ marginTop: '2rem', textAlign: 'center' }}>
            <button
              onClick={() => navigate('/work-with-us')}
              style={{
                padding: '1.2rem 3rem',
                background: '#D4AF37',
                color: '#1A1211',
                border: 'none',
                borderRadius: '50px',
                fontSize: '1rem',
                fontWeight: 'bold',
                cursor: 'pointer',
                fontFamily: '"Manrope", sans-serif',
                textTransform: 'uppercase',
                letterSpacing: '2px',
                boxShadow: '0 10px 30px rgba(212, 175, 55, 0.4)',
                position: 'relative',
                zIndex: 10,
              }}
            >
              Start a Project
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Services;
