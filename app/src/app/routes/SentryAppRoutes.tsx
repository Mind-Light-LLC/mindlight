import { Route, Routes } from 'react-router';
import * as Sentry from '@sentry/react';
import type { PublicAppRoute } from '@/app/routes/types';

const SentryRoutes = Sentry.withSentryReactRouterV6Routing(Routes);

export function SentryAppRoutes({ routes }: { routes: PublicAppRoute[] }) {
  return (
    <SentryRoutes>
      {routes.map((route) => (
        <Route key={route.path} path={route.path} element={route.element} />
      ))}
    </SentryRoutes>
  );
}
