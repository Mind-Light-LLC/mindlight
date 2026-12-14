import React, { lazy, Suspense } from 'react';
import { pricingPageStyles as styles } from '@features/marketing';

// eslint-disable-next-line no-restricted-syntax -- split MindLightScheduler out of the pricing tier chunk until Enterprise scheduling opens.
const loadMindLightScheduler = () => import('@features/marketing');
const LazyMindLightScheduler = lazy(() =>
  loadMindLightScheduler().then((m) => ({ default: m.MindLightScheduler })),
);

export type PricingTierGridTier = {
  id: string;
  name: string;
  price: string;
  period: string;
  priceNote?: string;
  description: string;
  cta: string;
  ctaAction: string;
  accent: string;
  popular?: boolean;
  features?: Array<{ label: string; included: boolean; enhanced?: string }>;
};

export type PricingTierGridProps = {
  tiers: PricingTierGridTier[];
  isStripeRedirecting: boolean;
  onSelectTier: (tier: PricingTierGridTier) => void;
  showCalendly?: boolean;
  calendlyUrl?: string;
};

function formatPrice(tier: PricingTierGridTier): string {
  if (!Number.isFinite(Number(tier.price))) return tier.price;
  return `$${tier.price}`;
}

export const PricingTierGrid: React.FC<PricingTierGridProps> = ({
  tiers,
  isStripeRedirecting,
  onSelectTier,
  showCalendly = false,
  calendlyUrl,
}) => (
  <>
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <caption className={styles.srOnly}>Mind Light organization plans</caption>
        <thead>
          <tr>
            <th className={styles.rowLabel} scope="col">
              <span className={styles.srOnly}>Plan</span>
            </th>
            {tiers.map((tier) => (
              <th key={tier.id} scope="col" className={styles.planName}>
                {tier.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            <th className={styles.rowLabel} scope="row">
              Price
            </th>
            {tiers.map((tier) => (
              <td key={tier.id}>
                <span className={styles.price}>{formatPrice(tier)}</span>
                {tier.period ? <span className={styles.period}>{tier.period}</span> : null}
                {tier.priceNote ? <span className={styles.priceNote}>{tier.priceNote}</span> : null}
              </td>
            ))}
          </tr>
          <tr>
            <th className={styles.rowLabel} scope="row">
              Includes
            </th>
            {tiers.map((tier) => (
              <td key={tier.id}>
                <p className={styles.description}>{tier.description}</p>
                <ul className={styles.features}>
                  {tier.features
                    ?.filter((feature) => feature.included)
                    .map((feature) => (
                      <li key={feature.label} className={styles.feature}>
                        {feature.label}
                        {feature.enhanced ? ` (${feature.enhanced})` : ''}
                      </li>
                    ))}
                </ul>
              </td>
            ))}
          </tr>
          <tr>
            <th className={styles.rowLabel} scope="row">
              <span className={styles.srOnly}>Choose</span>
            </th>
            {tiers.map((tier) => (
              <td key={tier.id}>
                <button
                  type="button"
                  className={styles.cta}
                  onClick={() => onSelectTier(tier)}
                  disabled={tier.ctaAction === 'checkout' && isStripeRedirecting}
                >
                  {isStripeRedirecting && tier.ctaAction === 'checkout'
                    ? 'Redirecting...'
                    : tier.cta}
                </button>
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
    {showCalendly && calendlyUrl ? (
      <div id="enterprise-calendly-embed" className={styles.calendly}>
        <Suspense fallback={null}>
          <LazyMindLightScheduler
            calendlyUrl={calendlyUrl}
            title="Enterprise · Choose a time to meet"
            tone="light"
            ariaLabel="Enterprise pricing Calendly scheduler"
            iframeTitle="Enterprise Pricing Calendly Scheduling"
          />
        </Suspense>
      </div>
    ) : null}
  </>
);
