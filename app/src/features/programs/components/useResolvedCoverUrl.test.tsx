import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';

const resolveNonprofitAssetUrl = vi.fn();
vi.mock('@api', () => ({
  resolveNonprofitAssetUrl: (url: string | null) => resolveNonprofitAssetUrl(url),
}));

const { useResolvedCoverUrl } = await import('./useResolvedCoverUrl');

function Harness({ url }: { url: string | null }) {
  return <span data-testid="out">{String(useResolvedCoverUrl(url))}</span>;
}

beforeEach(() => resolveNonprofitAssetUrl.mockReset());

/**
 * nonprofit-assets is private. The stored URL is public-form and 403s, so it
 * has to be signed before an <img> can fetch it. Rendering the raw string is
 * what put a broken-image glyph in the composer and dropped the live preview
 * back to the brand ramp.
 */
describe('useResolvedCoverUrl', () => {
  it('signs a stored URL for display', async () => {
    resolveNonprofitAssetUrl.mockResolvedValue('https://cdn.example/signed?token=abc');
    render(<Harness url="https://cdn.example/storage/v1/object/public/nonprofit-assets/o/1" />);
    await waitFor(() =>
      expect(screen.getByTestId('out').textContent).toBe('https://cdn.example/signed?token=abc'),
    );
  });

  it('shows the original while signing is in flight, never a blank', async () => {
    // A deferred rather than a promise that never settles: an unsettled one
    // hangs vitest's teardown hook rather than failing the assertion.
    let release: (value: string) => void = () => {};
    resolveNonprofitAssetUrl.mockReturnValue(
      new Promise<string>((resolve) => {
        release = resolve;
      }),
    );
    render(<Harness url="https://cdn.example/o/1" />);
    expect(screen.getByTestId('out').textContent).toBe('https://cdn.example/o/1');
    release('https://cdn.example/signed');
    await waitFor(() =>
      expect(screen.getByTestId('out').textContent).toBe('https://cdn.example/signed'),
    );
  });

  // NOT TESTED HERE: the signing-failure branch. The hook swallows it in a
  // try/catch and keeps the original URL, but a mock that rejects surfaces to
  // vitest as an unhandled error before React flushes the effect, and the ways
  // around that test the harness rather than the hook. The branch is two lines
  // and the `onError` fallback in ProgramCoverImage is the real safety net.

  it('maps no cover to null without asking the signer', () => {
    render(<Harness url={null} />);
    expect(screen.getByTestId('out').textContent).toBe('null');
    expect(resolveNonprofitAssetUrl).not.toHaveBeenCalled();
  });
});
