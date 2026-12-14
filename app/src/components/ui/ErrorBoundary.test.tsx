import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { lazy, Suspense } from 'react';

vi.mock('@lib/monitoring', () => ({ captureError: vi.fn(() => 'evt-root') }));
vi.mock('@lib/monitoringFailedCalls', () => ({ getMonitoringRelease: () => 'release-a' }));
vi.mock('@lib/chunkLoadRecovery', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@lib/chunkLoadRecovery')>()),
  reloadApplication: vi.fn(),
}));

import ErrorBoundary from './ErrorBoundary';
import { reloadApplication } from '@lib/chunkLoadRecovery';

function BrokenView({ message }: { message: string }): JSX.Element {
  throw new Error(message);
}

const chunkMessage = 'Failed to fetch dynamically imported module: /assets/old.js';

describe('ErrorBoundary recovery', () => {
  const swallow = (event: Event) => event.preventDefault();
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    vi.mocked(reloadApplication).mockClear();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    window.addEventListener('error', swallow);
  });
  afterEach(() => {
    window.removeEventListener('error', swallow);
    vi.restoreAllMocks();
  });

  it('commits a fallback before attempting to recover a cached rejected lazy import', async () => {
    const MissingView = lazy(() => Promise.reject(new TypeError(chunkMessage)));
    render(
      <ErrorBoundary>
        <Suspense fallback={<p>Loading</p>}>
          <MissingView />
        </Suspense>
      </ErrorBoundary>,
    );
    expect(
      await screen.findByRole('heading', { name: 'Page files could not load' }),
    ).toBeInTheDocument();
    expect(reloadApplication).toHaveBeenCalledTimes(1);
  });

  it('stops automatic reloads if the same release still cannot load', async () => {
    const first = render(
      <ErrorBoundary>
        <BrokenView message={chunkMessage} />
      </ErrorBoundary>,
    );
    expect(reloadApplication).toHaveBeenCalledTimes(1);
    first.unmount();
    render(
      <ErrorBoundary>
        <BrokenView message={chunkMessage} />
      </ErrorBoundary>,
    );
    expect(reloadApplication).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Reference evt-root')).toBeInTheDocument();
    expect(screen.queryByText(/notified|Reported automatically/)).not.toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Reload page' }));
    expect(reloadApplication).toHaveBeenCalledTimes(2);
  });

  it('keeps a usable fallback and explicit reload when session storage is blocked', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('Storage blocked');
    });
    render(
      <ErrorBoundary>
        <BrokenView message={chunkMessage} />
      </ErrorBoundary>,
    );
    expect(reloadApplication).not.toHaveBeenCalled();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Reload page' }));
    expect(reloadApplication).toHaveBeenCalledTimes(1);
  });

  it('preserves browser storage when the operator reloads an ordinary error', async () => {
    sessionStorage.setItem('unfinished-form', 'retained');
    localStorage.setItem('mindlight_beta_tier', 'retained');
    render(
      <ErrorBoundary>
        <BrokenView message="Cannot read properties of null" />
      </ErrorBoundary>,
    );
    expect(reloadApplication).not.toHaveBeenCalled();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Reload page' }));
    expect(reloadApplication).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem('unfinished-form')).toBe('retained');
    expect(localStorage.getItem('mindlight_beta_tier')).toBe('retained');
  });
});
