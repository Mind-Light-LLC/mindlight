import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import { useLocation } from 'react-router';

/** Hide devtools on immersive map routes so the corner toggle does not cover Mapbox attribution. */
export function MapAwareDevtools() {
  const { pathname } = useLocation();

  if (!import.meta.env.DEV) return null;
  if (pathname === '/map' || pathname === '/donormap') return null;

  return <ReactQueryDevtools initialIsOpen={false} buttonPosition="bottom-right" />;
}
