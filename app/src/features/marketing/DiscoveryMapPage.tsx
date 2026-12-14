import { motion } from 'framer-motion';
import { Link } from 'react-router';
import DiscoveryMapZoomHero from './discovery-map/DiscoveryMapZoomHero';
import FeatureCard from './discovery-map/FeatureCard';
import { DISCOVERY_MAP_FEATURES } from './discovery-map/discoveryMapFeatures';
import { C, FONT_STACK } from './discovery-map/tokens';
import { mediaBelow } from '@styles/breakpoints';

const DiscoveryMapPage = () => (
  <div
    style={{
      minHeight: '100vh',
      background: C.bg,
      color: C.text,
      fontFamily: FONT_STACK,
    }}
  >
    <DiscoveryMapZoomHero />

    <div
      style={{
        maxWidth: 760,
        margin: '0 auto',
        padding: '3rem 1.25rem',
        textAlign: 'center',
        borderTop: `1px solid ${C.border}`,
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        transition={{ duration: 0.6 }}
      >
        <h2
          style={{
            fontSize: 'clamp(1.7rem, 3vw, 2.4rem)',
            fontWeight: 300,
            letterSpacing: '-0.02em',
            lineHeight: 1.25,
            marginBottom: '0.85rem',
          }}
        >
          A global perspective on <span style={{ color: C.gold }}>local impact</span>.
        </h2>
        <p style={{ fontSize: '0.95rem', color: C.muted, lineHeight: 1.7, margin: 0 }}>
          The discovery map is the public front door for nonprofits on mindlight.studio —
          searchable, filterable, and built for donors who want to explore before they give.
        </p>
      </motion.div>
    </div>

    <div style={{ maxWidth: 1080, margin: '0 auto', padding: '0 1.25rem 1rem' }}>
      <motion.div
        initial={{ opacity: 0 }}
        whileInView={{ opacity: 1 }}
        viewport={{ once: true }}
        style={{ textAlign: 'center', marginBottom: '2.25rem' }}
      >
        <div
          style={{
            fontSize: '0.62rem',
            fontWeight: 700,
            letterSpacing: '0.24em',
            color: C.gold,
            textTransform: 'uppercase',
            marginBottom: '0.65rem',
          }}
        >
          Capabilities
        </div>
        <h2
          style={{
            fontSize: 'clamp(1.85rem, 3.2vw, 2.5rem)',
            fontWeight: 300,
            letterSpacing: '-0.02em',
            margin: 0,
          }}
        >
          Not just a map. A discovery engine.
        </h2>
      </motion.div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
          gap: '1rem',
        }}
        className="discovery-map-features-grid"
      >
        {DISCOVERY_MAP_FEATURES.map((feature, index) => (
          <FeatureCard key={feature.title} {...feature} index={index} />
        ))}
      </div>
    </div>

    <div
      style={{
        textAlign: 'center',
        padding: '3.5rem 1.25rem 5rem',
        borderTop: `1px solid ${C.border}`,
        marginTop: '2.5rem',
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
      >
        <h2
          style={{
            fontSize: 'clamp(1.85rem, 3.5vw, 2.75rem)',
            fontWeight: 300,
            letterSpacing: '-0.02em',
            marginBottom: '0.85rem',
          }}
        >
          Ready to explore?
        </h2>
        <p
          style={{
            fontSize: '0.95rem',
            color: C.muted,
            margin: '0 auto 1.5rem',
            maxWidth: 420,
            lineHeight: 1.65,
          }}
        >
          Open the live map and discover organizations making a difference near you.
        </p>
        <Link
          to="/map"
          className="ml-glass-cta ml-glass-cta--marketing ml-glass-cta--gold-dark"
          style={{
            padding: '1rem 2.25rem',
            fontSize: '0.78rem',
            textDecoration: 'none',
            textTransform: 'uppercase',
            borderStyle: 'solid',
            fontFamily: FONT_STACK,
          }}
        >
          Launch discovery map <span style={{ fontSize: '1.05rem' }}>→</span>
        </Link>
      </motion.div>
    </div>

    <style>
      {`
        @media ${mediaBelow('lg')} {
          .discovery-map-features-grid {
            grid-template-columns: 1fr !important;
          }
        }
      `}
    </style>
  </div>
);

export default DiscoveryMapPage;
