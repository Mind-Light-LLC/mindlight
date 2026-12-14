import React, { useEffect, useRef, useState } from 'react';
import { LandingPricingCard } from './LandingPricingCard';
import shellStyles from './landingShell.module.css';
import secStyles from './landingSections.module.css';
import type { AudienceRoleKey } from './positionPersonasData';
import {
  PRICING_AUDIENCE_TABS,
  buildAudiencePricingView,
  roleToPricingAudience,
  type PricingAudienceKey,
} from './pricingPlansData';

export interface LandingPricingSectionProps {
  reducedMotion: boolean;
  onOpenSchedule: () => void;
  onPrefetchSchedule?: () => void;
  activeRole?: AudienceRoleKey | null;
  onSelectAudience?: (audience: PricingAudienceKey) => void;
}

export function LandingPricingSection({
  reducedMotion,
  onOpenSchedule,
  onPrefetchSchedule,
  activeRole,
  onSelectAudience,
}: LandingPricingSectionProps): JSX.Element {
  const [annual, setAnnual] = useState(false);
  const [audience, setAudience] = useState<PricingAudienceKey>(() =>
    roleToPricingAudience(activeRole),
  );
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    if (activeRole) {
      setAudience(roleToPricingAudience(activeRole));
    }
  }, [activeRole]);

  const selectAudience = (next: PricingAudienceKey, moveFocus = false) => {
    setAudience(next);
    onSelectAudience?.(next);
    if (moveFocus) {
      const idx = PRICING_AUDIENCE_TABS.findIndex((t) => t.key === next);
      if (idx >= 0) {
        tabRefs.current[idx]?.focus();
        tabRefs.current[idx]?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
      }
    }
  };

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    const len = PRICING_AUDIENCE_TABS.length;
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % len;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + len) % len;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = len - 1;
    if (nextIdx !== null) {
      e.preventDefault();
      selectAudience(PRICING_AUDIENCE_TABS[nextIdx].key, true);
    }
  };

  const view = buildAudiencePricingView(audience, annual, activeRole);
  const gridClass =
    view.layout === 'four'
      ? secStyles.fourColGrid
      : view.layout === 'three'
        ? secStyles.threeColCardsGrid
        : secStyles.singleSpotlightGrid;

  return (
    <section
      id="sec-pricing"
      tabIndex={-1}
      data-draw-section="true"
      data-pricing-audience={audience}
      className={`${shellStyles.sectionWrap} ${secStyles.v8SurfaceMorning}`}
      style={{ background: 'transparent' }}
    >
      <div className={shellStyles.sectionContainer}>
        <div className={shellStyles.drawLine} />

        <div
          role="tablist"
          aria-label="Organization or member type"
          className={secStyles.ucTablist}
          style={{ marginBottom: 4, justifyContent: 'center' }}
        >
          {PRICING_AUDIENCE_TABS.map((tab, idx) => {
            const selected = tab.key === audience;
            return (
              <button
                key={tab.key}
                ref={(el) => {
                  tabRefs.current[idx] = el;
                }}
                id={`pricing-tab-${tab.key}`}
                type="button"
                role="tab"
                aria-selected={selected}
                tabIndex={selected ? 0 : -1}
                onClick={() => selectAudience(tab.key)}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                className={secStyles.ucPill}
                style={{ ['--uc-accent' as string]: tab.accent }}
              >
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div
          role="tabpanel"
          aria-labelledby={`pricing-tab-${audience}`}
          style={{ minHeight: 740, display: 'flex', flexDirection: 'column' }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 24 }}>
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                textAlign: 'center',
                gap: 16,
                width: '100%',
              }}
            >
              <h2
                className={shellStyles.mlSerif}
                style={{
                  margin: 0,
                  maxWidth: '100%',
                  fontSize: 'clamp(1.25rem, 2.75vw, 2.55rem)',
                  fontWeight: 600,
                  lineHeight: 1.08,
                  letterSpacing: '-0.02em',
                  whiteSpace: 'nowrap',
                }}
              >
                {view.headline}
              </h2>

              {view.supportsBillingToggle ? (
                <div
                  role="group"
                  aria-label="Billing interval"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    padding: 4,
                    borderRadius: 999,
                    border: '1px solid rgba(196, 174, 134, 0.5)',
                    background: 'rgba(255, 252, 245, 0.72)',
                    backdropFilter: 'blur(12px)',
                    WebkitBackdropFilter: 'blur(12px)',
                    minHeight: 44,
                  }}
                >
                  <button
                    type="button"
                    aria-pressed={!annual}
                    onClick={() => setAnnual(false)}
                    style={{
                      minHeight: 44,
                      padding: '0 16px',
                      borderRadius: 999,
                      border: 0,
                      background: !annual ? '#09090b' : 'transparent',
                      color: !annual ? '#f8f7f4' : '#52525b',
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    Monthly
                  </button>
                  <button
                    type="button"
                    aria-pressed={annual}
                    onClick={() => setAnnual(true)}
                    style={{
                      minHeight: 44,
                      padding: '0 16px',
                      borderRadius: 999,
                      border: 0,
                      background: annual ? '#09090b' : 'transparent',
                      color: annual ? '#f8f7f4' : '#52525b',
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                    }}
                  >
                    <span>Annual</span>
                    <span
                      style={{
                        fontSize: 11,
                        fontWeight: 600,
                        color: annual ? '#86efac' : '#15803d',
                      }}
                    >
                      · 2 months free
                    </span>
                  </button>
                </div>
              ) : null}
            </div>

            {view.bannerNote ? (
              <div
                style={{
                  padding: '10px 14px',
                  borderRadius: 12,
                  background: '#f0fdf4',
                  border: '1px solid rgba(21, 128, 61, 0.22)',
                  color: '#166534',
                  fontSize: 13,
                  fontWeight: 600,
                }}
              >
                {view.bannerNote}
              </div>
            ) : null}

            <div
              className={gridClass}
              style={{
                width: '100%',
                maxWidth: view.layout === 'single' ? 920 : '100%',
                margin: '0 auto',
              }}
            >
              {view.plans.map((p) => (
                <LandingPricingCard
                  key={`${audience}-${p.name}`}
                  audience={audience}
                  plan={p}
                  reducedMotion={reducedMotion}
                  onOpenSchedule={onOpenSchedule}
                  onPrefetchSchedule={onPrefetchSchedule}
                />
              ))}
            </div>
          </div>
        </div>

        <div
          style={{
            paddingTop: 14,
            display: 'flex',
            justifyContent: 'center',
          }}
        >
          <button
            type="button"
            onPointerEnter={onPrefetchSchedule}
            onFocus={onPrefetchSchedule}
            onClick={onOpenSchedule}
            style={{
              minHeight: 44,
              padding: '0 16px',
              borderRadius: 999,
              border: '1px solid rgba(24, 24, 27, 0.20)',
              background: '#ffffff',
              color: '#09090b',
              fontSize: 12,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Schedule a meeting →
          </button>
        </div>
      </div>
    </section>
  );
}
