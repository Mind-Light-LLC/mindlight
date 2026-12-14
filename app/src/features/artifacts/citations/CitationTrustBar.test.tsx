import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CitationTrustBar } from './CitationTrustBar';
import { emptyVerdictCounts, type VerdictCounts } from '../evidence/evidenceVerdict';
import type { CitationTrustSummary } from './useCitationTrust';

function summary(
  counts: Partial<VerdictCounts> = {},
  over: Partial<CitationTrustSummary> = {},
): CitationTrustSummary {
  const full = { ...emptyVerdictCounts(), ...counts };
  const total = Object.values(full).reduce((sum, n) => sum + n, 0);
  return {
    enabled: true,
    total,
    counts: full,
    refs: [],
    setEnabled: vi.fn(),
    toggle: vi.fn(),
    ...over,
  };
}

describe('CitationTrustBar', () => {
  it('renders nothing when the document cites nothing', () => {
    // An empty "0 of 0 traceable" on a hand-written document is noise, and worse,
    // implies a standard was applied where none was.
    const { container } = render(<CitationTrustBar summary={summary()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('reports the traceable count against the total', () => {
    render(<CitationTrustBar summary={summary({ traceable: 12, edited: 2 })} />);
    expect(screen.getByText('12 of 14')).toBeInTheDocument();
    expect(screen.getByText(/statements trace to your data/)).toBeInTheDocument();
  });

  it('says "traces", not "verified"', () => {
    // Phil cited a row; it did not audit the claim. Overstating that is the
    // failure this feature exists to prevent, so the wording is pinned.
    render(<CitationTrustBar summary={summary({ traceable: 3 })} />);
    const text = screen.getByRole('status').textContent ?? '';
    expect(text).toMatch(/trace/i);
    expect(text).not.toMatch(/verified|accurate|confirmed/i);
  });

  it('does NOT count unsealed citations as traceable', () => {
    // The state that most wants to be quietly treated as fine.
    render(<CitationTrustBar summary={summary({ traceable: 2, unsealed: 3 })} />);
    expect(screen.getByText('2 of 5')).toBeInTheDocument();
    expect(screen.getByRole('status').textContent).toMatch(/3 not re-checked/);
  });

  it('distinguishes evidence drift from a human edit', () => {
    // Two different failures that a single "stale" count used to blur together.
    render(
      <CitationTrustBar summary={summary({ traceable: 1, 'evidence-changed': 2, edited: 1 })} />,
    );
    const text = screen.getByRole('status').textContent ?? '';
    expect(text).toMatch(/2 may be out of date/);
    expect(text).toMatch(/1 edited since it was cited/);
  });

  it('reports citations that point at missing records', () => {
    render(<CitationTrustBar summary={summary({ traceable: 1, unresolved: 2 })} />);
    expect(screen.getByRole('status').textContent).toMatch(/2 point at missing records/);
  });

  it('never accuses anyone', () => {
    render(
      <CitationTrustBar
        summary={summary({
          traceable: 1,
          edited: 1,
          'evidence-changed': 1,
          unresolved: 1,
          unsealed: 1,
        })}
      />,
    );
    const text = screen.getByRole('status').textContent ?? '';
    expect(text).not.toMatch(/wrong|false|invalid|unbacked|error/i);
  });

  it('shows only the problem states that actually occur', () => {
    render(<CitationTrustBar summary={summary({ traceable: 4 })} />);
    const text = screen.getByRole('status').textContent ?? '';
    expect(text).not.toMatch(/edited|out of date|missing records|re-checked/);
  });

  it('singularizes for one citation', () => {
    render(<CitationTrustBar summary={summary({ traceable: 1 })} />);
    expect(screen.getByText(/statement traces to your data/)).toBeInTheDocument();
  });

  it('toggles the highlighting and reflects pressed state', () => {
    const toggle = vi.fn();
    const { rerender } = render(
      <CitationTrustBar summary={summary({ traceable: 2 }, { enabled: true, toggle })} />,
    );
    const button = screen.getByRole('button', { name: 'Hide highlighting' });
    expect(button).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(button);
    expect(toggle).toHaveBeenCalledTimes(1);

    rerender(<CitationTrustBar summary={summary({ traceable: 2 }, { enabled: false, toggle })} />);
    expect(screen.getByRole('button', { name: 'Show highlighting' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });
});
