import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetOverlayRuntime } from '@components/ui/modal/overlayRuntime';
import CanonicalMockupPreviewPage from './CanonicalMockupPreviewPage';

beforeEach(() => {
  resetOverlayRuntime();
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(() => 1200);
  Element.prototype.scrollIntoView = vi.fn();
  vi.stubGlobal('PointerEvent', MouseEvent);
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('CanonicalMockupPreviewPage', () => {
  it('mounts CanonicalMockupStudioSurface in the requested V8 scene', async () => {
    window.history.replaceState(null, '', '/__previews/mockup?scene=evening');
    render(<CanonicalMockupPreviewPage />);

    const frame = screen.getByTestId('canonical-mockup-preview');
    expect(frame).toHaveAttribute('data-scene', 'evening');
    expect(await screen.findByTestId('canonical-mockup-studio-surface')).toBeInTheDocument();
  });
});
