/// <reference types="vite/client" />
import React from 'react';
import ReactDOM from 'react-dom/client';
import {
  BrowserRouter,
  useLocation,
  useNavigationType,
  createRoutesFromChildren,
  matchRoutes,
} from 'react-router';
import * as Sentry from '@sentry/react';
import App from './App';
import ErrorBoundary from './components/ui/ErrorBoundary';
import { trackWebVitals, logPerformanceSummary } from './utils/performanceMonitoring';
import { initMonitoring } from './lib/monitoring';
import { startSyntheticAnalyticsGuard } from './lib/syntheticAnalyticsGuard';
import { installVitePreloadRecovery } from './lib/chunkLoadRecovery';
import { primeInitialLoadSequence } from './app/initialLoad';
import { clearSpaShellMismatch } from './app/spaShellGuard';
import './index.css';
import './styles/discoveryGlassSurfaces.css';
import './styles/utilities.css';
import './styles/design-system.css';
import './styles/theme-contract.css';
import './styles/glassMarketingCta.css';

// Initialize React Router Integration for Sentry
const routingIntegration = Sentry.reactRouterV6BrowserTracingIntegration({
  useEffect: React.useEffect,
  useLocation,
  useNavigationType,
  createRoutesFromChildren,
  matchRoutes,
});

// Initialize Monitoring (Sentry + PostHog)
initMonitoring([routingIntegration]);
// Synthetic test and monitoring accounts never count in product analytics.
startSyntheticAnalyticsGuard();
primeInitialLoadSequence();
installVitePreloadRecovery();

// Initialize Web Vitals tracking in production
if (import.meta.env.PROD) {
  trackWebVitals();
  window.addEventListener('load', () => {
    // Log performance summary after page fully loads
    setTimeout(logPerformanceSummary, 1000);
  });
}

/**
 * The runtime contrast audit (DR-001), development only and opt-in.
 *
 * Dynamically imported so it is never in a production bundle: the check is a
 * development instrument, and shipping a MutationObserver over the whole tree
 * to users to enforce a rule the tests already enforce would mean paying at
 * runtime for something proven at build time.
 *
 * Turn it on with `localStorage.mlContrastAudit = '1'` or `?contrast-audit`.
 * See docs/product/design-stencils/CONSTITUTION.md.
 */
if (import.meta.env.DEV) {
  /*
   * The ban on dynamic import() exists so route code is not split at runtime.
   * This is the inverse case: a STATIC import would pull a MutationObserver
   * based dev auditor into the production graph, where it can only cost users
   * bytes to re-check a rule the tests already prove. The DEV guard is folded
   * at build time, so this branch is unreachable in a production bundle.
   *
   * The marker below is deliberately one short line: `disable-next-line`
   * applies to the line immediately after it, and prettier will wrap a longer
   * one, which silently detaches it. That has already broken a guard comment in
   * UserProfileContext (see .claude/rules/lint-discipline.md).
   */
  // eslint-disable-next-line no-restricted-syntax -- dev-only, see above
  import('./lib/design/installContrastAudit')
    .then(({ installContrastAudit }) => installContrastAudit())
    .catch(() => {
      /* a dev instrument must never break the app it is measuring */
    });
}

const rootElement = document.getElementById('root');
clearSpaShellMismatch(document, rootElement);

ReactDOM.createRoot(rootElement!).render(
  <ErrorBoundary>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </ErrorBoundary>,
);
