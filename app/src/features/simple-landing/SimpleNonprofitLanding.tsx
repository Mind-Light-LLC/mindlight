import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useCalendly } from '@contexts/CalendlyContext';
import { DeviceStageHero } from './v8-landing/DeviceStageHero';
import { LandingClosingSection } from './v8-landing/LandingClosingSection';
import shellStyles from './v8-landing/landingShell.module.css';
import { LandingTopNav } from './v8-landing/LandingTopNav';
import { SandCanvasBackdrop } from './v8-landing/SandCanvasBackdrop';
import type { AudienceRoleKey } from './v8-landing/positionPersonasData';
import { pricingAudienceToRole } from './v8-landing/pricingPlansData';
import { parseLandingLegalTab, type LandingLegalTab } from './v8-landing/scrollHelpers';
import { useHomepageScrollChoreography } from './v8-landing/useHomepageScrollChoreography';

/* eslint-disable no-restricted-syntax -- code-split below-the-fold and legal views out of the landing hero chunk */
const LandingEcosystemBento = React.lazy(() =>
  import('./v8-landing/LandingEcosystemBento').then((m) => ({
    default: m.LandingEcosystemBento,
  })),
);
const LandingSecuritySection = React.lazy(() =>
  import('./v8-landing/LandingSecuritySection').then((m) => ({
    default: m.LandingSecuritySection,
  })),
);
const LandingPricingSection = React.lazy(() =>
  import('./v8-landing/LandingPricingSection').then((m) => ({ default: m.LandingPricingSection })),
);
const LandingLegalScreen = React.lazy(() =>
  import('./v8-landing/LandingLegalScreen').then((m) => ({ default: m.LandingLegalScreen })),
);
/* eslint-enable no-restricted-syntax */

interface HomepageScrollingShellProps {
  reducedMotion: boolean;
  openCalendly: () => void;
  prefetchCalendly?: () => void;
}

function HomepageScrollingShell({
  reducedMotion,
  openCalendly,
  prefetchCalendly,
}: HomepageScrollingShellProps): JSX.Element {
  const [selectedRole, setSelectedRole] = useState<AudienceRoleKey | null>(null);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const curtainRef = useRef<HTMLDivElement | null>(null);
  const heroScrimRef = useRef<HTMLDivElement | null>(null);
  const heroContentRef = useRef<HTMLDivElement | null>(null);
  const topFadeRef = useRef<HTMLDivElement | null>(null);
  const bottomFadeRef = useRef<HTMLDivElement | null>(null);

  const choreographyRefs = useMemo(
    () => ({
      rootRef,
      curtainRef,
      heroScrimRef,
      heroContentRef,
      topFadeRef,
      bottomFadeRef,
    }),
    [],
  );

  const { navTone } = useHomepageScrollChoreography(
    choreographyRefs,
    reducedMotion,
    shellStyles.targetCurrent,
  );

  useEffect(() => {
    if ('scrollRestoration' in window.history) window.history.scrollRestoration = 'manual';
    window.scrollTo(0, 0);
  }, []);

  return (
    <div ref={rootRef} className={shellStyles.pageRoot} style={{ background: '#f3ebdc' }}>
      <SandCanvasBackdrop reducedMotion={reducedMotion} />
      <div id="sec-top" tabIndex={-1} aria-hidden="true" className={shellStyles.topSentinel} />
      <div ref={topFadeRef} aria-hidden="true" className={shellStyles.topViewportFade} />
      <div ref={bottomFadeRef} aria-hidden="true" className={shellStyles.bottomViewportFade} />

      <LandingTopNav
        navTone={navTone === 'hero' ? 'morning' : navTone}
        reducedMotion={reducedMotion}
        onOpenSchedule={openCalendly}
        onPrefetchSchedule={prefetchCalendly}
      />

      <DeviceStageHero
        reducedMotion={reducedMotion}
        heroContentRef={heroContentRef}
        selectedRole={selectedRole}
        onSelectRole={setSelectedRole}
      />

      <div
        id="main-curtain-sheet"
        ref={curtainRef}
        className={shellStyles.curtainSheet}
        style={{ background: 'transparent', borderRadius: 0, boxShadow: 'none' }}
      >
        <Suspense
          fallback={
            <>
              <div id="sec-use-cases" style={{ minHeight: 420, background: '#fcfbf8' }} />
              <div id="sec-security" style={{ minHeight: 420, background: '#f6f1e6' }} />
              <div id="sec-pricing" style={{ minHeight: 420, background: '#ffffff' }} />
            </>
          }
        >
          <LandingEcosystemBento selectedRole={selectedRole} onSelectRole={setSelectedRole} />
          <LandingSecuritySection />
          <LandingPricingSection
            reducedMotion={reducedMotion}
            onOpenSchedule={openCalendly}
            onPrefetchSchedule={prefetchCalendly}
            activeRole={selectedRole}
            onSelectAudience={(aud) => setSelectedRole((prev) => pricingAudienceToRole(aud, prev))}
          />
        </Suspense>
        <LandingClosingSection
          onOpenSchedule={openCalendly}
          onPrefetchSchedule={prefetchCalendly}
          reducedMotion={reducedMotion}
        />
      </div>
    </div>
  );
}

export default function SimpleNonprofitLanding(): JSX.Element {
  const { openCalendly, prefetchCalendly } = useCalendly();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeLegalTab = parseLandingLegalTab(searchParams.get('legal'));

  const reducedMotion =
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (activeLegalTab) {
    const handleSelectTab = (nextTab: LandingLegalTab) => {
      const next = new URLSearchParams(searchParams);
      next.set('legal', nextTab);
      setSearchParams(next);
    };

    const handleBackToHome = () => {
      const next = new URLSearchParams(searchParams);
      next.delete('legal');
      setSearchParams(next);
    };

    return (
      <Suspense fallback={<div style={{ minHeight: '100dvh', background: '#f8f5ec' }} />}>
        <LandingLegalScreen
          activeTab={activeLegalTab}
          onSelectTab={handleSelectTab}
          onBackToHome={handleBackToHome}
        />
      </Suspense>
    );
  }

  return (
    <HomepageScrollingShell
      reducedMotion={reducedMotion}
      openCalendly={openCalendly}
      prefetchCalendly={prefetchCalendly}
    />
  );
}
