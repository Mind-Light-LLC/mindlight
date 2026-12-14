import * as Sentry from '@sentry/react';
import posthog from 'posthog-js';
import { getCookieConsent } from './cookieConsent';
import { scrubMonitoringBreadcrumb, scrubMonitoringEvent } from './monitoringScrub';
import { enrichMonitoringEvent } from './monitoringFailedCalls';
import { monitoringBuiltOn, monitoringEnvironment } from './monitoringEnvironment';
import { sanitizePosthogProperties, shouldUnmaskReplayElement } from './monitoringActions';

const ABORT_ERROR_MESSAGES = [
  'signal is aborted without reason',
  'the operation was aborted',
  'this operation was aborted',
];

const isAbortException = (exception) => {
  const type = String(exception?.type || '').toLowerCase();
  const value = String(exception?.value || '').toLowerCase();

  if (type === 'aborterror') {
    return true;
  }

  return ABORT_ERROR_MESSAGES.some((message) => value.includes(message));
};

export const shouldIgnoreMonitoringEvent = (event) => {
  const exceptions = event?.exception?.values || [];
  return exceptions.some(isAbortException);
};

export const initMonitoring = (extraIntegrations = []) => {
  // Initialize Sentry
  if (import.meta.env.VITE_SENTRY_DSN) {
    Sentry.init({
      dsn: import.meta.env.VITE_SENTRY_DSN,
      // PII safety: this app handles donor PII and payment forms. Do NOT let
      // Sentry auto-capture PII (IP/cookies/headers), and mask all text + media
      // in Session Replay so card fields, donor names/emails, and amounts are
      // never recorded in cleartext.
      sendDefaultPii: false,
      integrations: [
        ...extraIntegrations,
        Sentry.replayIntegration({
          maskAllText: true,
          blockAllMedia: true,
        }),
        Sentry.browserProfilingIntegration(),
        // Uncaught throws already reach Sentry via the global handlers. The
        // blind spot was the OPPOSITE shape: a failure that is caught, logged
        // with console.error and swallowed, so the tab renders an empty or
        // frozen surface and NOTHING is reported. That is what a rageclick
        // with no error trace looks like, and there are ~186 console.error
        // sites in src/ that could produce it. Promote them to reports.
        Sentry.captureConsoleIntegration({ levels: ['error'] }),
      ],
      // Performance Monitoring
      tracesSampleRate: import.meta.env.PROD ? 0.2 : 1.0,
      // Session Replay
      replaysSessionSampleRate: 0.1,
      replaysOnErrorSampleRate: 1.0,
      profilesSampleRate: 1.0,
      // One build serves staging and production, so the host decides
      // (monitoringEnvironment.ts). The release is the git sha the build was
      // made from, so an event resolves against that build's source maps.
      environment: monitoringEnvironment(window.location.hostname, import.meta.env.MODE),
      release: import.meta.env.VITE_ML_RELEASE || undefined,
      initialScope: {
        tags: { built_on: monitoringBuiltOn(import.meta.env.VITE_ML_BUILT_ON) },
      },
      // Last gate before anything leaves the device. See monitoringScrub.ts for
      // what is redacted and which live surface carries each identifier.
      beforeBreadcrumb(breadcrumb) {
        return scrubMonitoringBreadcrumb(breadcrumb);
      },
      beforeSend(event) {
        // Don't send errors in development unless explicitly needed
        if (import.meta.env.DEV && !import.meta.env.VITE_ENABLE_SENTRY_DEV) {
          return null;
        }
        // Browser and user-cancelled aborts are expected noise, not product bugs.
        if (shouldIgnoreMonitoringEvent(event)) {
          return null;
        }
        // Enrich AFTER the scrub so the route tag and the failed-call buffer
        // leave through the same gate as everything else.
        return enrichMonitoringEvent(scrubMonitoringEvent(event));
      },
    });
    console.info('✅ Sentry Initialized (' + import.meta.env.MODE + ')');
    if (import.meta.env.DEV && !import.meta.env.VITE_ENABLE_SENTRY_DEV) {
      console.info(
        'Sentry: events are not sent while `npm run dev` unless you set VITE_ENABLE_SENTRY_DEV=1 in .env.local (see .env.example).',
      );
    }
  } else {
    console.warn(
      'Sentry: VITE_SENTRY_DSN is not set; error monitoring is disabled. Add the DSN from Sentry → Project Settings → Client Keys to .env.local, and the same variable in the AWS build environment for production. See .env.example.',
    );
  }

  // Initialize PostHog
  //
  // SENTRY IS THE SINGLE DESTINATION FOR UNCAUGHT ERRORS. PostHog's
  // `capture_exceptions` is deliberately left OFF, which is why `$exception`
  // does not appear in this project's PostHog taxonomy. That absence is a
  // decision, not a gap: Sentry already has the DSN, the source-map upload,
  // release tracking, replay-on-error at 100%, React Router tracing, and both
  // error boundaries funnel through `captureError` into it. Turning PostHog's
  // on too would double-report every error to a second vendor, split triage
  // across two inboxes, and widen the PII surface for no added signal.
  // If you ever want the error visible next to product analytics, link to the
  // Sentry issue from an explicit `trackEvent`; do not enable a second capture.
  if (import.meta.env.VITE_POSTHOG_KEY) {
    posthog.init(import.meta.env.VITE_POSTHOG_KEY, {
      api_host: import.meta.env.VITE_POSTHOG_HOST || 'https://us.i.posthog.com',
      ui_host: 'https://us.posthog.com',
      person_profiles: 'identified_only',
      autocapture: true, // Automatically capture page views, clicks, etc.
      // AUTOCAPTURE IS A SEPARATE PIPELINE FROM SESSION REPLAY, and the
      // session_recording masking below does NOT apply to it. Left unmasked it
      // ships the clicked element's text and its aria-label / title / alt on
      // every click. This app binds uploaded FILE NAMES into an attachment
      // thumbnail's aria-label and title, and DONOR NAMES into aria-label on
      // the receipts donor rows, so both would leave the building as event
      // properties.
      //
      // Audited 2026-07-27: of 532 autocapture events captured to date, every
      // one carried only navigation chrome ("Grants", "Home", "Log In"). No
      // name or filename has actually escaped. That is because those surfaces
      // have barely been used, not because the pipeline is safe.
      //
      // The trade-off is deliberate: masking costs us "which nav item was
      // clicked" analytics, which we can recover with an explicit trackEvent
      // wherever we actually want it. A donor's name reaching a third-party
      // analytics vendor is not a trade we would make for that.
      mask_all_text: true,
      mask_all_element_attributes: true,
      capture_pageview: true,
      capture_pageleave: true,
      // Heatmaps: capture click, scroll, and mouse-movement maps (aggregate,
      // viewed via the PostHog Toolbar). Clickmap relies on autocapture and
      // scrollmap on pageleave, both enabled above.
      enable_heatmaps: true,
      // Count every visit, cookielessly, by default. Anonymous aggregate
      // analytics needs no consent: `persistence: 'memory'` stores nothing on
      // the device and creates no persistent identifier. Accepting the analytics
      // cookie upgrades to persistent, deduplicated tracking (see setAnalyticsConsent).
      // Browser Do-Not-Track is still honored.
      persistence: 'memory',
      respect_dnt: true,
      // PII safety: this app handles donor PII and payment forms. Inputs are
      // always masked; all text is masked by default and only elements inside a
      // `[data-ph-safe]` region are revealed. So even if Session Replay is
      // enabled, donor names, emails, amounts, and card fields stay masked.
      session_recording: {
        maskAllInputs: true,
        maskTextSelector: '*',
        maskTextFn: (text: string, element?: Element | null): string =>
          shouldUnmaskReplayElement(element) ? text : '*'.repeat(text.length),
      },
      // Belt and braces over the two mask flags: strip raw DOM text/elements
      // while allowing validated `ml_action` / `data-ml-action` slugs through.
      sanitize_properties: (properties, _event) =>
        sanitizePosthogProperties(properties as Record<string, unknown>),
      loaded: (_posthog) => {
        if (import.meta.env.DEV) {
          // Start in debug mode if needed or opt out
          // posthog.debug();
        }
      },
    });
    // Returning visitors who previously accepted: upgrade to persistent tracking.
    const consent = getCookieConsent();
    if (consent.hasConsented && consent.analytics) {
      setAnalyticsConsent(true);
    }
    console.info('✅ PostHog Initialized');
  } else {
    console.warn('⚠️ PostHog Key not found. Analytics disabled.');
  }
};

/**
 * Bridge the cookie-consent banner to PostHog persistence. Everyone is counted
 * anonymously and cookielessly by default (see init), so the landing pageview is
 * always captured with no reload. Granting the analytics cookie upgrades to
 * persistent, deduplicated tracking; revoking returns to cookieless memory
 * persistence (still counted, but anonymous). No-op when PostHog is not configured.
 */
export const setAnalyticsConsent = (granted: boolean) => {
  if (!import.meta.env.VITE_POSTHOG_KEY) return;
  posthog.set_config({ persistence: granted ? 'localStorage+cookie' : 'memory' });
};

/**
 * Returns the Sentry event id so a surface can show the person a reference
 * that support can look up, or null when nothing was reported.
 */
export const captureError = (
  error: unknown,
  context: Record<string, unknown> = {},
): string | null => {
  if (import.meta.env.VITE_SENTRY_DSN) {
    return Sentry.captureException(error, { extra: context });
  }
  console.error('Captured Error (Monitoring Disabled):', error, context);
  return null;
};

const UNCLAIMED_DASHBOARD_ID = 'unclaimed-user-dashboard';

export interface MonitoringOrganizationTraits {
  readonly plan_tier?: string;
  readonly is_demo?: boolean;
}

/**
 * Tag every later event with the active organization in Sentry and bind
 * PostHog group analytics (`organization`). Cleared with null on sign-out;
 * only opaque IDs and non-PII plan/demo traits are sent, never org names.
 */
export const setMonitoringOrganization = (
  nonprofitId: string | null,
  traits?: MonitoringOrganizationTraits,
): void => {
  const cleanId =
    nonprofitId && nonprofitId.trim() !== '' && nonprofitId !== UNCLAIMED_DASHBOARD_ID
      ? nonprofitId.trim()
      : null;
  if (import.meta.env.VITE_SENTRY_DSN) {
    Sentry.setTag('nonprofit_id', cleanId ?? undefined);
  }
  if (import.meta.env.VITE_POSTHOG_KEY && cleanId && typeof posthog.group === 'function') {
    posthog.group('organization', cleanId, traits ? { ...traits } : undefined);
  }
};

/**
 * Operational / diagnostic signal (not always an Error instance). Prefer in prod over raw console.
 * In development without Sentry, logs a single structured object for DevTools filtering.
 */
export const reportPhilOperationalIssue = (title: string, context: Record<string, unknown>) => {
  if (import.meta.env.VITE_SENTRY_DSN) {
    Sentry.captureMessage(title, { level: 'error', extra: context });
  }
  if (import.meta.env.DEV) {
    console.error(title, context);
  }
};

/**
 * Identify a user in PostHog for cross-session tracking.
 * Connects anonymous browsing data to a specific user ID.
 */
export const identifyUser = (userId, properties = {}) => {
  if (import.meta.env.VITE_POSTHOG_KEY) {
    posthog.identify(userId, properties);
  }
};

/**
 * Clears the user identity on logout.
 */
export const resetUserIdentity = () => {
  if (import.meta.env.VITE_POSTHOG_KEY) {
    posthog.reset();
  }
};

export const trackEvent = (eventName, properties = {}) => {
  if (import.meta.env.VITE_POSTHOG_KEY) {
    posthog.capture(eventName, properties);
  }
};

export const trackApprovalDecision = (
  decision: 'approved' | 'declined',
  ok: boolean,
  surface: 'task_row' | 'focused_sheet',
  workspaceTab: string,
): void => {
  trackEvent('approval_decided', { decision, ok, surface, workspace_tab: workspaceTab });
};

/** Set when this browser opted out because a synthetic account signed in. */
const SYNTHETIC_OPT_OUT_KEY = 'ml_synthetic_analytics_opt_out';

const readSyntheticOptOut = (): boolean => {
  try {
    return window.localStorage.getItem(SYNTHETIC_OPT_OUT_KEY) === '1';
  } catch {
    return false;
  }
};

const writeSyntheticOptOut = (on: boolean): void => {
  try {
    if (on) window.localStorage.setItem(SYNTHETIC_OPT_OUT_KEY, '1');
    else window.localStorage.removeItem(SYNTHETIC_OPT_OUT_KEY);
  } catch {
    // Storage blocked: PostHog's own opt-out record still holds for this page.
  }
};

/**
 * Synthetic test and monitoring accounts are never counted (see
 * syntheticAnalyticsGuard.ts). A synthetic sign-in opts this browser out of
 * PostHog capture, which PostHog keeps across reloads. A real sign-in clears only
 * an opt-out this switch made, never one the person chose. No-op without PostHog.
 */
export const setSyntheticAnalyticsSession = (isSynthetic: boolean): void => {
  if (!import.meta.env.VITE_POSTHOG_KEY) return;
  if (isSynthetic) {
    posthog.opt_out_capturing();
    writeSyntheticOptOut(true);
    return;
  }
  if (readSyntheticOptOut()) {
    posthog.clear_opt_in_out_capturing();
    writeSyntheticOptOut(false);
  }
};

/**
 * Capture marketing attribution from the URL and register it for all
 * subsequent events in the current session.
 */
export const captureAttribution = () => {
  if (!import.meta.env.VITE_POSTHOG_KEY) return;

  const params = new URLSearchParams(window.location.search);
  const utmParams = {};
  const signals = [
    'utm_source',
    'utm_medium',
    'utm_campaign',
    'utm_term',
    'utm_content',
    'ref',
    'source',
  ];

  signals.forEach((param) => {
    const value = params.get(param);
    if (value) utmParams[param] = value;
  });

  if (Object.keys(utmParams).length > 0) {
    // Registers these properties as "super properties" that are
    // sent with every subsequent event.
    posthog.register(utmParams);
  }
};
