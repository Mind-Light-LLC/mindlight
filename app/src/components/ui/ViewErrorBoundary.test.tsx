import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { lazy, Suspense } from 'react';

/**
 * The crash card's second door (FLAG_IT_PROGRAM.md, frame B): Flag it opens the
 * sheet with the Sentry event id and the error attached. Try Again stays. The
 * door draws only while a host is mounted, so a public page's card never
 * carries a button that dispatches to nobody.
 */
const openFlagIt = vi.fn();
const hasFlagItHost = vi.fn(() => true);
vi.mock('@features/flags', () => ({
  hasFlagItHost: () => hasFlagItHost(),
  openFlagIt: (...args: unknown[]) => openFlagIt(...args),
}));
vi.mock('@lib/monitoring', () => ({ captureError: () => 'evt-123' }));
vi.mock('@lib/monitoringFailedCalls', () => ({ getMonitoringRelease: () => 'rel-1' }));
vi.mock('@lib/chunkLoadRecovery', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@lib/chunkLoadRecovery')>()),
  reloadApplication: vi.fn(),
}));

import ViewErrorBoundary from './ViewErrorBoundary';
import { reloadApplication } from '@lib/chunkLoadRecovery';

function Boom(): JSX.Element {
  throw new Error('Deadline reads Sep 31');
}

describe('ViewErrorBoundary', () => {
  // A thrown render reaches jsdom's window error event as well as the boundary;
  // both are the point of the test, so neither is printed.
  const swallow = (event: Event) => event.preventDefault();
  let quiet: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    sessionStorage.clear();
    openFlagIt.mockReset();
    vi.mocked(reloadApplication).mockClear();
    hasFlagItHost.mockReturnValue(true);
    quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    window.addEventListener('error', swallow);
  });
  afterEach(() => {
    window.removeEventListener('error', swallow);
    quiet.mockRestore();
  });

  it('Flag it dispatches with the event id and the error; Try Again stays primary', async () => {
    const user = userEvent.setup();
    render(
      <ViewErrorBoundary viewName="Grants">
        <Boom />
      </ViewErrorBoundary>,
    );
    expect(
      screen.getByRole('heading', { name: 'Grants encountered an issue' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Reference evt-123/)).toBeInTheDocument();
    expect(screen.queryByText(/Reported automatically|Your data is safe/)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Flag it' }));
    expect(openFlagIt).toHaveBeenCalledTimes(1);
    expect(openFlagIt).toHaveBeenCalledWith({
      source: 'error_card',
      evidence: { sentry_event_id: 'evt-123', error: 'Deadline reads Sep 31' },
    });
    expect(screen.getByRole('button', { name: 'Try Again' })).toBeInTheDocument();
    expect(screen.getByText(/flag it and the error comes attached/)).toBeInTheDocument();
  });

  it('with no host mounted the card keeps Try Again and draws no door', () => {
    hasFlagItHost.mockReturnValue(false);
    render(
      <ViewErrorBoundary viewName="Home">
        <Boom />
      </ViewErrorBoundary>,
    );
    expect(screen.getByRole('button', { name: 'Try Again' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Flag it' })).not.toBeInTheDocument();
    expect(screen.queryByText(/flag it and the error comes attached/)).not.toBeInTheDocument();
    expect(openFlagIt).not.toHaveBeenCalled();
  });

  it('automatically reloads once per release for a rejected lazy import', async () => {
    const loadView = vi.fn(() =>
      Promise.reject(
        new TypeError('Failed to fetch dynamically imported module: /assets/team-old.js'),
      ),
    );
    const MissingView = lazy(loadView);
    render(
      <ViewErrorBoundary viewName="Team Hub">
        <Suspense fallback={<p>Loading team</p>}>
          <MissingView />
        </Suspense>
      </ViewErrorBoundary>,
    );
    await screen.findByRole('button', { name: 'Reload page' });
    expect(reloadApplication).toHaveBeenCalledTimes(1);
    expect(loadView).toHaveBeenCalledTimes(1);
  });

  it.each([false, true])(
    'stops automatic reloads after one attempt and offers manual recovery, minimal=%s',
    async (minimal) => {
      sessionStorage.setItem('chunk-load-reload:rel-1', 'true');
      const loadView = vi.fn(() =>
        Promise.reject(
          new TypeError('Failed to fetch dynamically imported module: /assets/grants-old.js'),
        ),
      );
      const MissingView = lazy(loadView);
      const onRetry = vi.fn();
      render(
        <ViewErrorBoundary viewName="Grants" minimal={minimal} onRetry={onRetry}>
          <Suspense fallback={<p>Loading grants</p>}>
            <MissingView />
          </Suspense>
        </ViewErrorBoundary>,
      );
      const reloadButton = await screen.findByRole('button', { name: 'Reload page' });
      expect(reloadApplication).not.toHaveBeenCalled();
      await userEvent.setup().click(reloadButton);
      expect(reloadApplication).toHaveBeenCalledTimes(1);
      expect(onRetry).not.toHaveBeenCalled();
      expect(loadView).toHaveBeenCalledTimes(1);
    },
  );

  it('keeps in-place retry working for ordinary render errors', async () => {
    let failed = true;
    const onRetry = vi.fn(() => {
      failed = false;
    });
    function RecoveringView() {
      if (failed) throw new Error('Organization read failed');
      return <p>Organization loaded</p>;
    }
    render(
      <ViewErrorBoundary viewName="Home" onRetry={onRetry}>
        <RecoveringView />
      </ViewErrorBoundary>,
    );
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try Again' }));
    expect(screen.getByText('Organization loaded')).toBeInTheDocument();
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(reloadApplication).not.toHaveBeenCalled();
  });
});
