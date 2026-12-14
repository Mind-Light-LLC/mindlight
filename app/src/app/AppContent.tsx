import '../styles/main.css';
import React, { useMemo } from 'react';
import { useLocation } from 'react-router';
import { useDevice } from '@contexts/DeviceContext';
import { useProgressiveNonprofits } from '@hooks/useNonprofits';
import { getRouteShellMeta } from '@/app/shell/routeShell';
import { useGlobalAppEvents } from '@/app/shell/useGlobalAppEvents';
import { AppShell } from '@/app/shell/AppShell';
import { buildPublicAppRoutes } from '@/app/routes/buildPublicAppRoutes';
import { MapAwareDevtools } from '@/app/MapAwareDevtools';

type DeviceShell = { isMobile: boolean };

function useAppDevice(): DeviceShell {
  const device = useDevice() as { isMobile: boolean };
  return { isMobile: device.isMobile };
}

export function AppContent() {
  const { pathname, search } = useLocation();
  const device = useAppDevice();
  const { isMobileBypassed, activePrincipalKind, toast, closeToast } = useGlobalAppEvents();

  const embedGivingChromeStrip =
    /^\/donate\/[^/]+\/[^/]+/.test(pathname) && new URLSearchParams(search).get('embed') === '1';

  const shell = useMemo(
    () => getRouteShellMeta(pathname, { embedGivingChromeStrip }),
    [pathname, embedGivingChromeStrip],
  );

  // Route-gated warm start: the directory sweep is megabytes of org rows, so
  // it may only fetch where the giving map actually renders it (see
  // `needsNonprofitDirectory` in routeShell). Everywhere else the hook stays
  // idle. On /map, starting the query here at route entry warms the shared
  // React Query cache before the lazy-loaded map chunk mounts its own
  // `useProgressiveNonprofits`. Nothing is destructured on purpose: no route
  // element consumes the rows, so the route table below stays static instead
  // of rebuilding on every incremental page of the fetch.
  useProgressiveNonprofits({
    enableLiveRealtime: shell.enableNonprofitLiveRealtime && shell.needsNonprofitDirectory,
    enabled: shell.needsNonprofitDirectory,
  });

  const routes = useMemo(() => buildPublicAppRoutes(), []);

  return (
    <>
      <AppShell
        shell={shell}
        device={device}
        isMobileBypassed={isMobileBypassed}
        activePrincipalKind={activePrincipalKind}
        toast={toast}
        onToastClose={closeToast}
        routes={routes}
      />
      <MapAwareDevtools />
    </>
  );
}
