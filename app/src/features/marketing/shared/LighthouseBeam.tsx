import { useEffect, useState } from 'react';
import { HERO_LIGHTHOUSE_BEAM_PERIOD_S } from './heroLighthouseConstants';

/**
 * LighthouseBeam — rotating cone of warm light anchored at the far-right lighthouse,
 * sweeping across the hero and washing over the copy for a shallow 3D feel.
 */
const LighthouseBeam = (): JSX.Element => {
  const [reduceMotion, setReduceMotion] = useState<boolean>(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduceMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReduceMotion(e.matches);
    if (mq.addEventListener) {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    mq.addListener(onChange);
    return () => mq.removeListener(onChange);
  }, []);

  const beamPeriod = `${HERO_LIGHTHOUSE_BEAM_PERIOD_S}s`;

  const ambientCone =
    'conic-gradient(' +
    'from -8deg at 100% 42%,' +
    'rgba(255, 228, 150, 0.00) 0deg,' +
    'rgba(255, 228, 150, 0.08) 8deg,' +
    'rgba(255, 215, 110, 0.32) 20deg,' +
    'rgba(255, 228, 150, 0.12) 32deg,' +
    'rgba(255, 228, 150, 0.00) 46deg,' +
    'rgba(255, 228, 150, 0.00) 360deg' +
    ')';

  const textWashCone =
    'conic-gradient(' +
    'from -8deg at 100% 42%,' +
    'rgba(255, 240, 190, 0.00) 0deg,' +
    'rgba(255, 240, 190, 0.05) 10deg,' +
    'rgba(255, 232, 160, 0.22) 22deg,' +
    'rgba(255, 240, 190, 0.06) 34deg,' +
    'rgba(255, 240, 190, 0.00) 48deg,' +
    'rgba(255, 240, 190, 0.00) 360deg' +
    ')';

  const radialMask =
    'radial-gradient(ellipse 85% 70% at 100% 42%, rgba(0,0,0,1) 0%, rgba(0,0,0,0.75) 38%, rgba(0,0,0,0) 72%)';

  const textMask =
    'linear-gradient(90deg, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.7) 55%, rgba(0,0,0,0) 100%)';

  const keyframes = `
    @keyframes ml-lighthouse-beam-sweep {
      from { transform: rotate(0deg); }
      to   { transform: rotate(360deg); }
    }
  `;

  const beamMotionStyle = reduceMotion
    ? { transform: 'rotate(-18deg)' }
    : {
        animation: `ml-lighthouse-beam-sweep ${beamPeriod} linear infinite`,
      };

  return (
    <>
      <style>{keyframes}</style>
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          overflow: 'hidden',
          pointerEvents: 'none',
          zIndex: 1,
        }}
      >
        <div
          style={{
            position: 'absolute',
            top: '42%',
            right: '0',
            width: '200vmax',
            height: '200vmax',
            transformOrigin: '100% 50%',
            willChange: 'transform',
            ...beamMotionStyle,
          }}
        >
          <div
            style={{
              position: 'absolute',
              inset: 0,
              backgroundImage: ambientCone,
              WebkitMaskImage: radialMask,
              maskImage: radialMask,
              filter: 'blur(22px)',
            }}
          />
          <div
            style={{
              position: 'absolute',
              inset: 0,
              backgroundImage: textWashCone,
              WebkitMaskImage: `${textMask}, ${radialMask}`,
              maskImage: `${textMask}, ${radialMask}`,
              WebkitMaskComposite: 'source-in',
              maskComposite: 'intersect',
              mixBlendMode: 'soft-light',
              filter: 'blur(12px)',
            }}
          />
        </div>
      </div>
    </>
  );
};

export default LighthouseBeam;
