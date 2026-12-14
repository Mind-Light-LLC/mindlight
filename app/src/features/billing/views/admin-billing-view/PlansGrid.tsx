import { lazy, Suspense, useState } from 'react';
import { ENTERPRISE_CALENDLY_URL } from '@hooks/useStripePricing';
import { PLANS } from './constants';
import styles from './plansGrid.module.css';

// eslint-disable-next-line no-restricted-syntax -- split MindLightScheduler out of the admin billing chunk until Enterprise scheduling opens.
const loadMindLightScheduler = () => import('@features/marketing');
const LazyMindLightScheduler = lazy(() =>
  loadMindLightScheduler().then((m) => ({ default: m.MindLightScheduler })),
);

interface PlansGridProps {
  currentPlan: string;
  currentRank: number;
  isAdmin: boolean;
  isRedirecting: boolean;
  handlePlanSelect: (planId: string) => void;
}

const PlansGrid = ({
  currentPlan,
  currentRank,
  isAdmin,
  isRedirecting,
  handlePlanSelect,
}: PlansGridProps) => {
  const [showCalendly, setShowCalendly] = useState(false);

  return (
    <div>
      <div className={styles.grid}>
        {PLANS.map((plan) => {
          const isCurrent = currentPlan === plan.id;
          const isDowngrade = plan.rank < currentRank;
          const canChange = isAdmin && plan.id !== 'enterprise';
          return (
            <article
              key={plan.id}
              className={isCurrent ? `${styles.plan} ${styles.current}` : styles.plan}
            >
              <h3 className={styles.name}>{plan.name}</h3>
              <p className={styles.price}>
                {plan.price}
                {plan.period ? <span className={styles.period}>{plan.period}</span> : null}
              </p>
              <ul className={styles.features}>
                {plan.features.map((feature) => (
                  <li key={feature}>{feature}</li>
                ))}
              </ul>
              {isCurrent ? (
                <div className={styles.currentLabel}>Current plan</div>
              ) : plan.id === 'enterprise' ? (
                <button
                  type="button"
                  className={styles.action}
                  onClick={() => setShowCalendly((prev) => !prev)}
                >
                  Choose a Time to Meet
                </button>
              ) : (
                <button
                  type="button"
                  className={styles.action}
                  onClick={() => canChange && handlePlanSelect(plan.id)}
                  disabled={!canChange || isRedirecting}
                  title={!canChange ? 'Only admins can change the subscription plan' : undefined}
                >
                  {isRedirecting
                    ? 'Redirecting...'
                    : isDowngrade
                      ? `Downgrade to ${plan.name}`
                      : `Upgrade to ${plan.name}`}
                </button>
              )}
            </article>
          );
        })}
      </div>
      {showCalendly ? (
        <Suspense fallback={null}>
          <LazyMindLightScheduler
            calendlyUrl={ENTERPRISE_CALENDLY_URL}
            title="Enterprise · Choose a time to meet"
            tone="auto"
            onClose={() => setShowCalendly(false)}
            iframeTitle="Enterprise Pricing Calendly Scheduling"
          />
        </Suspense>
      ) : null}
    </div>
  );
};

export default PlansGrid;
