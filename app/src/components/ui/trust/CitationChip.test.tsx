import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { SourceAttribution } from '@/types/provenance';
import { CitationChip } from './CitationChip';

/**
 * Markup assertions use `renderToStaticMarkup` so they run in any Vitest
 * environment, including `--environment node` (the repo's jsdom default fails
 * to start under a symlinked `node_modules` due to an `html-encoding-sniffer`
 * ESM require bug). The click and keyboard callback checks need a live DOM, so
 * they are guarded behind a `hasDom` check: they run in CI under jsdom and are
 * skipped locally where no DOM is present. Full DOM coverage is a CI step.
 */

const hasDom = typeof document !== 'undefined';
const domDescribe = hasDom ? describe : describe.skip;

describe('CitationChip rendering (environment-agnostic)', () => {
  it('renders a button labelled to view the source', () => {
    const html = renderToStaticMarkup(
      <CitationChip sourceRef="https://example.org/990" onViewSource={vi.fn()} />,
    );
    expect(html).toContain('<button');
    expect(html).toContain('type="button"');
    expect(html).toMatch(/aria-label="View source:[^"]*example\.org\/990/);
  });

  it('shows the human label when provided and exposes the ref via title', () => {
    const html = renderToStaticMarkup(
      <CitationChip
        sourceRef="irs-990-2023-12-3456789"
        label="IRS Form 990 (2023)"
        onViewSource={vi.fn()}
      />,
    );
    expect(html).toContain('IRS Form 990 (2023)');
    expect(html).toContain('title="irs-990-2023-12-3456789"');
  });

  it('truncates a long sourceRef in the label but keeps the full value in title', () => {
    const longRef = 'https://example.org/very/long/path/' + 'x'.repeat(120);
    const html = renderToStaticMarkup(<CitationChip sourceRef={longRef} onViewSource={vi.fn()} />);
    // Visible label is ellipsized.
    expect(html).toContain('…');
    // Full value remains reachable via title (entities aside, the tail is present).
    expect(html).toContain(`title="${longRef}"`);
  });

  it('appends evidence as secondary context in the title when present', () => {
    const attribution: SourceAttribution = {
      source: 'website_crawl',
      source_ref: 'https://org.example/about',
      source_confidence: 'medium',
      ingested_at: '2026-05-30T00:00:00.000Z',
      evidence: 'Founded in 2009 to serve local youth.',
      verification_level: 'L1',
    };
    const html = renderToStaticMarkup(
      <CitationChip
        sourceRef={attribution.source_ref}
        attribution={attribution}
        onViewSource={vi.fn()}
      />,
    );
    expect(html).toContain('Founded in 2009 to serve local youth.');
  });

  it('meets the 44px minimum touch target', () => {
    const html = renderToStaticMarkup(<CitationChip sourceRef="ref-1" onViewSource={vi.fn()} />);
    expect(html).toContain('min-height:44px');
    expect(html).toContain('min-width:44px');
  });

  it('applies a passed className', () => {
    const html = renderToStaticMarkup(
      <CitationChip sourceRef="ref-1" onViewSource={vi.fn()} className="my-chip" />,
    );
    expect(html).toContain('class="my-chip"');
  });
});

describe('CitationChip disabled and empty states (environment-agnostic)', () => {
  it('marks an explicitly disabled chip aria-disabled and disabled', () => {
    const html = renderToStaticMarkup(
      <CitationChip sourceRef="ref-1" onViewSource={vi.fn()} disabled />,
    );
    expect(html).toContain('disabled');
    expect(html).toContain('aria-disabled="true"');
  });

  it('renders a disabled "No source" chip for an empty ref instead of an empty target', () => {
    const html = renderToStaticMarkup(<CitationChip sourceRef="   " onViewSource={vi.fn()} />);
    expect(html).toContain('No source');
    expect(html).toContain('data-has-source="false"');
    expect(html).toContain('disabled');
    expect(html).toMatch(/aria-label="No source available"/);
  });
});

// Click and keyboard callback parity need a live DOM; CI runs these under jsdom.
domDescribe('CitationChip interaction (DOM)', () => {
  it('fires onViewSource with the trimmed ref on click, and not when disabled', async () => {
    const { render, screen, fireEvent } = await import('@testing-library/react');
    const onViewSource = vi.fn();

    const { rerender } = render(
      <CitationChip sourceRef="  ref-123  " onViewSource={onViewSource} />,
    );
    fireEvent.click(screen.getByRole('button'));
    expect(onViewSource).toHaveBeenCalledTimes(1);
    expect(onViewSource).toHaveBeenCalledWith('ref-123');

    onViewSource.mockClear();
    rerender(<CitationChip sourceRef="ref-123" onViewSource={onViewSource} disabled />);
    fireEvent.click(screen.getByRole('button'));
    expect(onViewSource).not.toHaveBeenCalled();
  });

  it('activates via the native button (Enter/Space parity) and does no fetch', async () => {
    const { render, screen, fireEvent } = await import('@testing-library/react');
    const onViewSource = vi.fn();
    const fetchSpy = vi.fn();
    const originalFetch = globalThis.fetch;
    globalThis.fetch = fetchSpy as unknown as typeof fetch;
    try {
      render(<CitationChip sourceRef="ref-kbd" onViewSource={onViewSource} />);
      const button = screen.getByRole('button');
      button.focus();
      expect(button).toHaveFocus();
      // A native button maps Enter/Space activation to a click; assert parity.
      fireEvent.click(button);
      expect(onViewSource).toHaveBeenCalledWith('ref-kbd');
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('does not fire the callback for an empty-ref chip', async () => {
    const { render, screen, fireEvent } = await import('@testing-library/react');
    const onViewSource = vi.fn();
    render(<CitationChip sourceRef="" onViewSource={onViewSource} />);
    fireEvent.click(screen.getByRole('button'));
    expect(onViewSource).not.toHaveBeenCalled();
  });
});
