import React from 'react';
import { pricingPageStyles as styles } from '@features/marketing';

/**
 * Verification is free on every plan and is never a paid feature.
 * Plans buy tools, never trust.
 */
export const PricingVerificationNote: React.FC = () => (
  <section className={styles.trust} aria-labelledby="pricing-verification">
    <h2 id="pricing-verification" className={styles.trustTitle}>
      Verification is free. Trust is never for sale.
    </h2>
    <p className={styles.trustBody}>
      Every nonprofit completes the same free verification to unlock its public profile and
      donations. Paying for Plus upgrades your tools. It never buys verification, badges, or
      ranking.
    </p>
  </section>
);
