import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import {
  useStripePricing,
  ANNUAL_SAVINGS_LABEL,
  ENTERPRISE_CALENDLY_URL,
  ORG_USAGE_NOTE,
} from '@hooks/useStripePricing';
import useStripeCheckout from '@hooks/useStripeCheckout';
import PageMeta from '@components/ui/PageMeta';
import { trackEvent } from '@lib/monitoring';
import { buildClaimPath } from '@lib/claimFlow';
import { PricingTierGrid, type PricingTierGridTier } from './PricingTierGrid';
import { PricingVerificationNote } from './PricingVerificationNote';
import { pricingPageStyles as styles } from '@features/marketing';

const ASSURANCES = [
  {
    title: 'No hidden fees',
    desc: 'The price you see is the price you pay. No setup costs.',
  },
  {
    title: 'Cancel anytime',
    desc: 'No contracts. Move back to Standard whenever you want.',
  },
  {
    title: 'Your data stays yours',
    desc: 'Bank-level encryption and row-level security.',
  },
];

const Pricing = () => {
  const navigate = useNavigate();
  const [billingInterval, setBillingInterval] = useState<'month' | 'year'>('month');
  const [showCalendly, setShowCalendly] = useState(false);

  const { tiers: stripeTiers, isLoading: isLoadingStripe } = useStripePricing();

  const displayTiers = useMemo(() => {
    const tiers = stripeTiers || [];
    if (billingInterval === 'month') return tiers;
    return tiers.map((tier) => {
      const annual = Number(tier.priceAnnual);
      if (tier.id === 'free' || !annual) return tier;
      return {
        ...tier,
        price: String(Math.round(annual / 12)),
        period: '/mo billed annually',
        priceNote: `$${annual}/yr. ${tier.priceNote}`,
      };
    });
  }, [stripeTiers, billingInterval]);

  const isLoading = isLoadingStripe && !stripeTiers;

  const queryParams = new URLSearchParams(window.location.search);
  const npId = queryParams.get('npId');
  const { redirectToCheckout, isRedirecting: isStripeRedirecting } = useStripeCheckout(npId);

  useEffect(() => {
    document.body.classList.add('pricing-page-active');
    trackEvent('pricing_viewed');
    return () => document.body.classList.remove('pricing-page-active');
  }, []);

  useEffect(() => {
    const style = document.createElement('style');
    style.id = 'pricing-page-styles';
    style.textContent = `
            .pricing-page-active .user-menu-container,
            .pricing-page-active .side-panel,
            .pricing-page-active .floating-sidebar,
            .pricing-page-active [class*="sidebar"],
            .pricing-page-active [class*="side-menu"] {
                display: none !important;
                opacity: 0 !important;
                pointer-events: none !important;
            }
        `;
    document.head.appendChild(style);
    return () => {
      const existingStyle = document.getElementById('pricing-page-styles');
      if (existingStyle) existingStyle.remove();
    };
  }, []);

  const handleCTA = async (tier: PricingTierGridTier) => {
    if (tier.ctaAction === 'calendly') {
      trackEvent('enterprise_calendly_opened');
      setShowCalendly(true);
      setTimeout(() => {
        document
          .getElementById('enterprise-calendly-embed')
          ?.scrollIntoView({ behavior: 'smooth' });
      }, 50);
      return;
    }

    if (!npId) {
      navigate(buildClaimPath({ source: 'pricing' }));
      return;
    }

    if (tier.ctaAction === 'checkout') {
      await redirectToCheckout(tier.id, billingInterval);
      return;
    }

    navigate(buildClaimPath({ source: 'pricing' }));
  };

  if (isLoading) {
    return (
      <div className={styles.loading} role="status">
        Loading plans
      </div>
    );
  }

  return (
    <>
      <PageMeta
        title="Pricing | Standard, Plus, Pro & Enterprise Plans for Nonprofits"
        description="Flat organization pricing with all team members included and no per-seat or per-task fees. Standard is free forever, Mind Light Plus is $50/mo, Pro is $250/mo, and Enterprise offers custom capacity via Calendly."
        path="/pricing"
        type="pricing"
      />
      <div className={styles.page}>
        <div className={styles.inner}>
          <header className={styles.header}>
            <p className={styles.kicker}>Pricing</p>
            <h1 className={styles.title}>Compare plans</h1>
            <p className={styles.lede}>
              One price for the organization. Every seat is included. No per-task fees.
            </p>
            <div role="group" aria-label="Billing interval" className={styles.toggle}>
              <button
                type="button"
                className={styles.toggleBtn}
                aria-pressed={billingInterval === 'month'}
                onClick={() => setBillingInterval('month')}
              >
                Monthly
              </button>
              <button
                type="button"
                className={styles.toggleBtn}
                aria-pressed={billingInterval === 'year'}
                onClick={() => setBillingInterval('year')}
              >
                Annual, {ANNUAL_SAVINGS_LABEL}
              </button>
            </div>
          </header>

          <PricingTierGrid
            tiers={displayTiers}
            isStripeRedirecting={isStripeRedirecting}
            onSelectTier={handleCTA}
            showCalendly={showCalendly}
            calendlyUrl={ENTERPRISE_CALENDLY_URL}
          />

          <section className={styles.note} aria-labelledby="pricing-org-usage">
            <h2 id="pricing-org-usage" className={styles.noteTitle}>
              {ORG_USAGE_NOTE.title}
            </h2>
            <ul className={styles.noteList}>
              {ORG_USAGE_NOTE.lines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </section>

          <PricingVerificationNote />

          <section className={styles.assurances} aria-label="Plan terms">
            {ASSURANCES.map((item) => (
              <div key={item.title} className={styles.assurance}>
                <h2>{item.title}</h2>
                <p>{item.desc}</p>
              </div>
            ))}
          </section>

          <p className={styles.contact}>
            Questions go to <a href="mailto:contact@mindlight.studio">contact@mindlight.studio</a>.
          </p>
        </div>
      </div>
    </>
  );
};

export default Pricing;
