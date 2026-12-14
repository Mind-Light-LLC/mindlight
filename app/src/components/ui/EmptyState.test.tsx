import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Inbox, Sparkles } from 'lucide-react';
import { EmptyState } from './EmptyState';

describe('EmptyState', () => {
  it('renders the icon, title, and optional description', () => {
    render(
      <EmptyState icon={Inbox} title="No records yet" description="Add a record to get started." />,
    );
    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.getByText('No records yet')).toBeInTheDocument();
    expect(screen.getByText(/add a record/i)).toBeInTheDocument();
  });

  it('renders primaryAction and fires its onClick', () => {
    const onClick = vi.fn();
    render(
      <EmptyState
        icon={Inbox}
        title="Empty"
        primaryAction={{ label: 'Create one', icon: Sparkles, onClick }}
      />,
    );
    const btn = screen.getByRole('button', { name: /create one/i });
    expect(btn).toBeInTheDocument();
    fireEvent.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('renders both actions when provided', () => {
    const primary = vi.fn();
    const secondary = vi.fn();
    render(
      <EmptyState
        icon={Inbox}
        title="Empty"
        primaryAction={{ label: 'Go', onClick: primary }}
        secondaryAction={{ label: 'Skip', onClick: secondary }}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /^go$/i }));
    fireEvent.click(screen.getByRole('button', { name: /^skip$/i }));
    expect(primary).toHaveBeenCalledTimes(1);
    expect(secondary).toHaveBeenCalledTimes(1);
  });

  /**
   * The primary action is the brand-gold pill unless the caller names an
   * accent. Most empty states are not inside a workspace that owns a colour,
   * so gold has to stay the default rather than something to opt out of.
   */
  it('keeps the brand gold pill when no accent is given', () => {
    render(
      <EmptyState icon={Inbox} title="Empty" primaryAction={{ label: 'Go', onClick: vi.fn() }} />,
    );
    const style = screen.getByRole('button', { name: /^go$/i }).getAttribute('style') ?? '';
    expect(style).toContain('rgba(212, 175, 55, 0.88)');
    expect(style).toContain('rgb(26, 26, 26)');
  });

  it('paints the primary action in a named accent, ink chosen for contrast', () => {
    // The Programs emerald. White measures 3.77:1 on it, under the 4.5:1 text
    // bar, so the ink flips dark rather than the fill being darkened away from
    // the nav colour.
    render(
      <EmptyState
        icon={Inbox}
        title="Empty"
        accent="#059669"
        primaryAction={{ label: 'Go', onClick: vi.fn() }}
        secondaryAction={{ label: 'Skip', onClick: vi.fn() }}
      />,
    );
    const primary = screen.getByRole('button', { name: /^go$/i }).getAttribute('style') ?? '';
    expect(primary).toContain('rgb(5, 150, 105)');
    expect(primary).toContain('rgb(26, 26, 26)');
    expect(primary).not.toContain('212, 175, 55');

    // The secondary takes a tint of the same accent so the pair reads as a set,
    // but never the solid fill: one accent CTA per empty state.
    const secondary = screen.getByRole('button', { name: /^skip$/i }).getAttribute('style') ?? '';
    expect(secondary).toContain('rgba(5, 150, 105, 0.35)');
    expect(secondary).toContain('transparent');
  });

  it('supports size="sm" vs size="lg" scaling', () => {
    const { rerender, container } = render(<EmptyState icon={Inbox} title="x" size="sm" />);
    const smallIconWrap = container.querySelector(
      'div[style*="border-radius: 50%"]',
    ) as HTMLElement;
    expect(smallIconWrap).toHaveStyle({ width: '44px', height: '44px' });

    rerender(<EmptyState icon={Inbox} title="x" size="lg" />);
    const bigIconWrap = container.querySelector('div[style*="border-radius: 50%"]') as HTMLElement;
    expect(bigIconWrap).toHaveStyle({ width: '84px', height: '84px' });
  });
});
