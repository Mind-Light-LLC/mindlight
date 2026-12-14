import React, { useEffect, useRef, useState, type RefObject } from 'react';
import { useNavigate } from 'react-router';
import type { FederatedNonprofit } from '@lib/nonprofitFederatedSearch';
import { NonprofitPicker } from '../components/NonprofitPicker';
import { NotListedFooterLink } from '../components/NotListedFooterLink';
import shellStyles from './landingShell.module.css';
import { scrollToLandingSection } from './scrollHelpers';

const HERO_VIDEO = '/videos/home-hero-2026.mp4';
const HERO_POSTER = '/videos/home-hero-2026-poster.jpg';

export const HERO_NONPROFIT_TYPES = [
  'Food Banks.',
  'Community Centers.',
  'Youth Programs.',
  'Health Clinics.',
  'Housing Shelters.',
  'Senior Centers.',
  'Arts Centers.',
  'Legal Aid.',
] as const;

export interface LandingHeroSectionProps {
  onPick: (row: FederatedNonprofit) => void;
  reducedMotion: boolean;
  heroScrimRef: RefObject<HTMLDivElement | null>;
  heroContentRef: RefObject<HTMLDivElement | null>;
}

export function LandingHeroSection({
  onPick,
  reducedMotion,
  heroScrimRef,
  heroContentRef,
}: LandingHeroSectionProps): JSX.Element {
  const navigate = useNavigate();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [paused, setPaused] = useState(reducedMotion);
  const [activeTypeIdx, setActiveTypeIdx] = useState(0);

  useEffect(() => {
    if (reducedMotion || paused) return undefined;
    const timer = window.setInterval(() => {
      setActiveTypeIdx((prev) => (prev + 1) % HERO_NONPROFIT_TYPES.length);
    }, 2600);
    return () => window.clearInterval(timer);
  }, [paused, reducedMotion]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || reducedMotion || typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        const onScreen = entries.some((entry) => entry.isIntersecting);
        if (onScreen && !paused) void video.play()?.catch(() => undefined);
        else video.pause();
      },
      { threshold: 0.05 },
    );
    observer.observe(video);
    return () => observer.disconnect();
  }, [paused, reducedMotion]);

  const toggleReel = () => {
    const video = videoRef.current;
    const nextPaused = !paused;
    setPaused(nextPaused);
    if (!video) return;
    if (nextPaused) video.pause();
    else void video.play()?.catch(() => undefined);
  };

  return (
    <section id="sec-hero" className={shellStyles.stickyHero}>
      <video
        ref={videoRef}
        autoPlay={!reducedMotion}
        muted
        loop
        playsInline
        preload="metadata"
        poster={HERO_POSTER}
        aria-hidden="true"
        className={shellStyles.heroVideo}
      >
        <source src={HERO_VIDEO} type="video/mp4" />
      </video>

      <div ref={heroScrimRef} aria-hidden="true" className={shellStyles.heroScrim} />

      <main className={shellStyles.heroInner}>
        <div ref={heroContentRef} className={shellStyles.heroContent}>
          <h1 className={`${shellStyles.mlSerif} ${shellStyles.heroH1}`}>
            We Service
            <br />
            <span
              data-testid="hero-nonprofit-carousel"
              style={{
                display: 'inline-block',
                height: '1.18em',
                overflow: 'hidden',
                verticalAlign: 'top',
              }}
            >
              <span
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  transform: `translate3d(0, -${activeTypeIdx * 1.18}em, 0)`,
                  transition: reducedMotion
                    ? 'none'
                    : 'transform 560ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
              >
                {HERO_NONPROFIT_TYPES.map((label, idx) => (
                  <span
                    key={label}
                    aria-hidden={idx !== activeTypeIdx}
                    style={{
                      height: '1.18em',
                      lineHeight: '1.18em',
                      display: 'flex',
                      alignItems: 'center',
                      whiteSpace: 'nowrap',
                      color: '#ebc969',
                    }}
                  >
                    {label}
                  </span>
                ))}
              </span>
            </span>
          </h1>

          <p className={shellStyles.heroLead}>
            Bridging technology and goodwill so your team stays focused on the mission.
          </p>

          <div style={{ width: '100%', maxWidth: 530 }}>
            <NonprofitPicker
              onPick={onPick}
              autoFocus={false}
              placeholder="Search for your nonprofit by name or EIN..."
              style={{ width: '100%' }}
              inputStyle={{
                padding: '0.9rem 3.2rem 0.9rem 1.2rem',
                fontSize: 'clamp(14px, 1.15vw, 15px)',
                borderRadius: '18px',
                background: 'rgba(255, 253, 249, 0.97)',
                border: '1px solid rgba(24, 24, 27, 0.16)',
              }}
              renderFooter={({ query, searchFailed }) =>
                searchFailed ? null : (
                  <NotListedFooterLink
                    query={query}
                    onClick={(q) =>
                      navigate('/onboarding', { state: { landingQuery: q, landingManual: true } })
                    }
                  />
                )
              }
            />
          </div>

          <div className={shellStyles.heroActionRow}>
            <button
              type="button"
              onClick={() => scrollToLandingSection('#sec-text-phil', reducedMotion)}
              style={{
                minHeight: 50,
                padding: '0 24px',
                borderRadius: 999,
                border: '1px solid rgba(235, 201, 105, 0.54)',
                background: 'rgba(235, 201, 105, 0.18)',
                backdropFilter: 'blur(10px)',
                WebkitBackdropFilter: 'blur(10px)',
                color: '#fde68a',
                fontSize: '0.95rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Text Phil →
            </button>
          </div>
        </div>
      </main>

      {/* Bottom Scroll Cue */}
      <button
        type="button"
        aria-label="Scroll down to workspace"
        onClick={() => scrollToLandingSection('#sec-workspace', reducedMotion)}
        style={{
          position: 'absolute',
          left: '50%',
          bottom: 20,
          transform: 'translateX(-50%)',
          zIndex: 12,
          width: 44,
          height: 44,
          borderRadius: 999,
          border: '1px solid rgba(255, 255, 255, 0.28)',
          background: 'rgba(13, 16, 20, 0.46)',
          backdropFilter: 'blur(8px)',
          color: '#f4f4f5',
          fontSize: 14,
          cursor: 'pointer',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        ↓
      </button>

      {/* Clean Pause / Play Control */}
      <button
        type="button"
        aria-pressed={paused}
        onClick={toggleReel}
        style={{
          position: 'absolute',
          right: 84,
          bottom: 20,
          zIndex: 12,
          minHeight: 44,
          padding: '0 16px',
          borderRadius: 999,
          border: '1px solid rgba(255, 255, 255, 0.24)',
          background: 'rgba(13, 16, 20, 0.52)',
          backdropFilter: 'blur(12px)',
          color: '#f4f4f5',
          fontSize: 12,
          fontWeight: 600,
          cursor: 'pointer',
        }}
      >
        {paused ? 'Play' : 'Pause'}
      </button>
    </section>
  );
}
