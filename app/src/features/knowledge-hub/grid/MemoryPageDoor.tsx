/**
 * The way in to the Memory card page. `useMemoryCardGrid` is unconditionally on
 * for every resolved organization so the rail's Memory and files link opens the
 * v8 card page without flashing or waiting on feature-flag reads. `MemoryCardPage`
 * stays behind `lazy()` here because `V8DashboardFrame` imports `@features/knowledge-hub`
 * eagerly on every workspace route; lazy-loading here keeps the initial shell
 * bundle lean and avoids top-level barrel cycles with `@features/phil`.
 */
import { Suspense, lazy } from 'react';
import { SurfaceState } from '@components/ui/SurfaceState';
import type { MemoryCardPageProps } from './MemoryCardPage';

const UNRESOLVED_WORKSPACE_ID = 'unclaimed-user-dashboard';

// eslint-disable-next-line no-restricted-syntax -- V8DashboardFrame imports @features/knowledge-hub eagerly; lazy-loading MemoryCardPage keeps the shell chunk within budget and cycle-free
const LazyMemoryCardPage = lazy(() => import('./MemoryCardPage'));

/** True for every resolved organization workspace. */
export function useMemoryCardGrid(nonprofitId: string | null | undefined): boolean {
  return Boolean(nonprofitId && nonprofitId !== UNRESOLVED_WORKSPACE_ID);
}

export function MemoryPageDoor(props: MemoryCardPageProps) {
  return (
    <Suspense
      fallback={<SurfaceState state="loading" shape="rows" lines={3} label="Loading Memory" />}
    >
      <LazyMemoryCardPage {...props} />
    </Suspense>
  );
}
