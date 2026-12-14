/* eslint-disable no-restricted-syntax -- Route-level code splitting is required for initial-load performance. */
import type { PublicAppRoute } from '@/app/routes/types';
import { lazyNamedRoute } from '@/app/routes/lazyRoute';

const PublicGivingPage = lazyNamedRoute<
  typeof import('@features/public-giving'),
  'PublicGivingPage',
  Record<string, never>
>(() => import('@features/public-giving'), 'PublicGivingPage');
const PublicGivingThankYouPage = lazyNamedRoute<
  typeof import('@features/public-giving'),
  'PublicGivingThankYouPage',
  Record<string, never>
>(() => import('@features/public-giving'), 'PublicGivingThankYouPage');

/**
 * Hosted `/donate/...` surfaces (anonymous invoke to donate-public).
 * Set `VITE_PUBLIC_GIVING_ENABLED=false` to unregister routes (404).
 */
export function buildPublicGivingRoutes(): PublicAppRoute[] {
  if (import.meta.env.VITE_PUBLIC_GIVING_ENABLED === 'false') {
    return [];
  }

  return [
    {
      path: '/donate/:nonprofitId/:campaignId/thank-you',
      element: <PublicGivingThankYouPage />,
    },
    {
      path: '/donate/:nonprofitId/:campaignId',
      element: <PublicGivingPage />,
    },
  ];
}
