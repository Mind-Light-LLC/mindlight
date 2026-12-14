import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Link } from 'react-router';
import discoveryMapSatellite from '@assets/images/mockups/discovery_map_new.png';
import MarkerPin from './MarkerPin';
import { DISCOVERY_MAP_HERO_MARKER, DISCOVERY_MAP_SECONDARY_MARKERS } from './discoveryMapFeatures';
import { C, FONT_STACK, goldTextStyle } from './tokens';
import { mediaBelow } from '@styles/breakpoints';

type ZoomPhase = 'invite' | 'zooming' | 'revealed';

const MAP_ZOOM = {
  invite: { scale: 2.85, x: '-12%', y: '-14%' },
  zooming: { scale: 1, x: '0%', y: '0%' },
  revealed: { scale: 1, x: '0%', y: '0%' },
} as const;

const DiscoveryMapZoomHero = () => {
  const [phase, setPhase] = useState<ZoomPhase>('invite');
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduceMotion(mq.matches);
    if (mq.matches) setPhase('revealed');
    const onChange = (event: MediaQueryListEvent) => {
      setReduceMotion(event.matches);
      if (event.matches) setPhase('revealed');
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const handleMarkerClick = () => {
    if (phase !== 'invite' || reduceMotion) return;
    setPhase('zooming');
    window.setTimeout(() => setPhase('revealed'), 2200);
  };

  const mapMotion =
    MAP_ZOOM[phase === 'invite' ? 'invite' : phase === 'zooming' ? 'zooming' : 'revealed'];

  return (
    <section
      style={{
        position: 'relative',
        background: C.bg,
        color: C.text,
        fontFamily: FONT_STACK,
        padding: 'clamp(5rem, 11vh, 6rem) 1.25rem 2.5rem',
      }}
    >
      <div
        style={{
          maxWidth: 1080,
          margin: '0 auto',
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 0.95fr) minmax(0, 1.15fr)',
          gap: 'clamp(1.25rem, 3vw, 2rem)',
          alignItems: 'center',
        }}
        className="discovery-map-hero-grid"
      >
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
        >
          <div
            style={{
              fontSize: '0.62rem',
              fontWeight: 700,
              letterSpacing: '0.28em',
              color: C.gold,
              textTransform: 'uppercase',
              marginBottom: '0.75rem',
            }}
          >
            Discovery Network
          </div>

          <h1
            style={{
              fontSize: 'clamp(2.1rem, 4.4vw, 3.2rem)',
              fontWeight: 300,
              letterSpacing: '-0.03em',
              lineHeight: 1.08,
              marginBottom: '0.85rem',
            }}
          >
            See your <span style={goldTextStyle}>impact</span>, mapped.
          </h1>

          <p
            style={{
              fontSize: '0.96rem',
              color: C.muted,
              lineHeight: 1.65,
              marginBottom: '1.25rem',
              maxWidth: 420,
            }}
          >
            Click the pin to zoom out from a single nonprofit into the full discovery map — the same
            markers and glass chrome donors see on mindlight.studio/map.
          </p>

          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
            <Link
              to="/map"
              className="ml-glass-cta ml-glass-cta--marketing ml-glass-cta--gold-dark"
              style={{
                textDecoration: 'none',
                textTransform: 'uppercase',
                borderStyle: 'solid',
                fontFamily: FONT_STACK,
                fontSize: '0.78rem',
              }}
            >
              Launch the map <span style={{ fontSize: '1rem' }}>→</span>
            </Link>
          </div>
        </motion.div>

        <div
          style={{
            position: 'relative',
            borderRadius: 24,
            overflow: 'hidden',
            border: `1px solid ${C.border}`,
            boxShadow: '0 28px 70px rgba(0,0,0,0.55), 0 0 0 1px rgba(212,175,55,0.08)',
            aspectRatio: '16 / 11',
            background: '#050807',
          }}
        >
          <motion.div
            style={{
              position: 'absolute',
              inset: '-8%',
              transformOrigin: `${DISCOVERY_MAP_HERO_MARKER.left} ${DISCOVERY_MAP_HERO_MARKER.top}`,
            }}
            animate={mapMotion}
            transition={{
              duration: phase === 'zooming' ? 2.15 : 0,
              ease: [0.22, 1, 0.36, 1],
            }}
          >
            <img
              src={discoveryMapSatellite}
              alt=""
              aria-hidden
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                display: 'block',
                userSelect: 'none',
                pointerEvents: 'none',
              }}
            />

            <div
              style={{
                position: 'absolute',
                left: DISCOVERY_MAP_HERO_MARKER.left,
                top: DISCOVERY_MAP_HERO_MARKER.top,
                transform: 'translate(-50%, -50%)',
                zIndex: 3,
              }}
            >
              <MarkerPin
                color={DISCOVERY_MAP_HERO_MARKER.color}
                initials={DISCOVERY_MAP_HERO_MARKER.initials}
                logoUrl={DISCOVERY_MAP_HERO_MARKER.logoUrl}
                selected={phase !== 'invite'}
                pulsing={phase === 'invite'}
                onClick={handleMarkerClick}
                ariaLabel={DISCOVERY_MAP_HERO_MARKER.label}
              />
            </div>

            <AnimatePresence>
              {(phase === 'revealed' || phase === 'zooming') &&
                DISCOVERY_MAP_SECONDARY_MARKERS.map((marker, index) => (
                  <motion.div
                    key={marker.id}
                    initial={{ opacity: 0, scale: 0.35 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{
                      delay: phase === 'zooming' ? 0.45 + index * 0.08 : 0,
                      duration: 0.55,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                    style={{
                      position: 'absolute',
                      left: marker.left,
                      top: marker.top,
                      transform: 'translate(-50%, -50%)',
                    }}
                  >
                    <MarkerPin
                      color={marker.color}
                      initials={marker.initials}
                      logoUrl={marker.logoUrl}
                      ariaLabel={`${marker.name} nonprofit marker`}
                    />
                  </motion.div>
                ))}
            </AnimatePresence>
          </motion.div>

          <AnimatePresence>
            {phase === 'invite' ? (
              <motion.p
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.35 }}
                style={{
                  position: 'absolute',
                  left: '50%',
                  bottom: '12%',
                  transform: 'translateX(-50%)',
                  margin: 0,
                  padding: '0.45rem 0.85rem',
                  borderRadius: 999,
                  background: 'rgba(8, 10, 9, 0.78)',
                  border: '1px solid rgba(212, 175, 55, 0.28)',
                  backdropFilter: 'blur(16px)',
                  WebkitBackdropFilter: 'blur(16px)',
                  fontSize: '0.68rem',
                  fontWeight: 700,
                  letterSpacing: '0.12em',
                  textTransform: 'uppercase',
                  color: C.gold,
                  pointerEvents: 'none',
                }}
              >
                Click the pin to zoom out
              </motion.p>
            ) : null}
          </AnimatePresence>

          <div
            style={{
              position: 'absolute',
              inset: 0,
              pointerEvents: 'none',
              background:
                'radial-gradient(circle at center, transparent 42%, rgba(2,3,2,0.35) 100%)',
            }}
          />
        </div>
      </div>

      <style>
        {`
          @media ${mediaBelow('lg')} {
            .discovery-map-hero-grid {
              grid-template-columns: 1fr !important;
            }
          }
        `}
      </style>
    </section>
  );
};

export default DiscoveryMapZoomHero;
