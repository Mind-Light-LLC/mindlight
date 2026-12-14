import { render, screen } from '@testing-library/react';
import { BadgeCheck, ShieldCheck } from 'lucide-react';
import { describe, expect, it } from 'vitest';
import { StatusPill, type StatusPillTone } from './StatusPill';

describe('StatusPill', () => {
  it('renders all three tones with accessible text and decorative icons', () => {
    const tones: readonly StatusPillTone[] = ['success', 'warning', 'neutral'];
    for (const tone of tones) {
      const { container, unmount } = render(
        <StatusPill tone={tone} icon={BadgeCheck}>
          Status {tone}
        </StatusPill>,
      );
      expect(screen.getByText(`Status ${tone}`)).toBeInTheDocument();
      const root = container.firstElementChild as HTMLElement;
      expect(root).toHaveAttribute('data-tone', tone);
      expect(root.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
      unmount();
    }
  });

  it('supports sm size and bare mode without an icon', () => {
    const { container } = render(
      <StatusPill tone="neutral" size="sm" bare icon={ShieldCheck}>
        Reviewed
      </StatusPill>,
    );
    const root = container.firstElementChild as HTMLElement;
    expect(root).toHaveAttribute('data-size', 'sm');
    expect(screen.getByText('Reviewed')).toBeInTheDocument();
  });
});
