/* eslint-disable no-restricted-syntax -- Route-level code splitting is required for initial-load performance. */
import { Navigate } from 'react-router';
import { lazyRoute } from '@/app/routes/lazyRoute';
import type { PublicAppRoute } from '@/app/routes/types';

type LegalPageProps = {
  type: 'terms' | 'privacy' | 'disclaimer' | 'sms';
};

const LegalPage = lazyRoute<LegalPageProps>(() => import('@components/LegalPage'));
const EventView = lazyRoute(() => import('@features/events/EventView'));
const EventStageScreen = lazyRoute(() => import('@features/events/stage/EventStageScreen'));
const Guide = lazyRoute(() => import('@features/intelligence/Guide'));
const PaymentHandling = lazyRoute(() => import('@features/marketing/PaymentHandling'));
const PrivacyStandardsPage = lazyRoute(() => import('@features/marketing/PrivacyStandardsPage'));
const SecurityPage = lazyRoute(() => import('@features/marketing/security'));
const BlogIndexPage = lazyRoute(() => import('@features/blog/BlogIndexPage'));
const BlogPostPage = lazyRoute(() => import('@features/blog/BlogPostPage'));
const PublicFormPage = lazyRoute(() => import('@features/forms/PublicFormPage'));
const StatusPage = lazyRoute(() => import('@features/status/StatusPage'));
const DeveloperDocsPage = lazyRoute(() => import('@features/developer-docs/DeveloperDocsPage'));

export function buildLegalEventsMarketingRoutes(): PublicAppRoute[] {
  return [
    { path: '/terms', element: <LegalPage type="terms" /> },
    { path: '/privacy', element: <PrivacyStandardsPage /> },
    { path: '/privacy-policy', element: <LegalPage type="privacy" /> },
    { path: '/security', element: <SecurityPage /> },
    { path: '/security-assurance', element: <Navigate to="/security" replace /> },
    // Public by design: a visitor must be able to read this while signed out,
    // during an outage. Data comes from the status-public Edge function.
    { path: '/status', element: <StatusPage /> },
    // Public by design: the API docs, read before anyone has an account. Also
    // the root of api.mindlight.studio. /developers/errors is where every
    // problem `type` URL the API returns points.
    { path: '/developers', element: <DeveloperDocsPage /> },
    { path: '/developers/errors', element: <DeveloperDocsPage /> },
    { path: '/disclaimer', element: <LegalPage type="disclaimer" /> },
    // Public by design: carriers verify the texting opt-in call to action here.
    { path: '/sms', element: <LegalPage type="sms" /> },
    { path: '/event/:id', element: <EventView /> },
    { path: '/events/:id/stage', element: <EventStageScreen /> },
    { path: '/event/:id/stage', element: <EventStageScreen /> },
    { path: '/guide', element: <Guide /> },
    { path: '/payment-handling', element: <PaymentHandling /> },
    { path: '/resources/blog', element: <BlogIndexPage /> },
    { path: '/resources/blog/:slug', element: <BlogPostPage /> },
    // Public form link. Anonymous by design; RLS decides what is visible.
    { path: '/f/:formId', element: <PublicFormPage /> },
  ];
}
