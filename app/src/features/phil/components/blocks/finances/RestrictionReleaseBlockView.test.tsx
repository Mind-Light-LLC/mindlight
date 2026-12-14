import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { RestrictionReleaseBlockView } from './RestrictionReleaseBlockView';
import type { RestrictionReleaseBlock } from './financesBlockTypes';

const block: RestrictionReleaseBlock = {
  kind: 'finances.restriction_release',
  id: 'rr-1',
  currency: 'USD',
  fund: { id: 'f-1', name: 'Youth Arts Fund', restriction: 'temporarily_restricted' },
  restrictedMinor: 1_000_000,
  releaseMinor: 250_000,
  purpose: 'Teaching artist stipends.',
  term: {
    source: 'Grant agreement',
    reference: 'Section 4.2',
    clause: 'Funds may be used for stipends.',
  },
  requiresApproval: true,
  approvalRevision: 3,
};

describe('RestrictionReleaseBlockView', () => {
  it('shows the restricted amount, the release and the cited clause', () => {
    render(<RestrictionReleaseBlockView block={block} />);
    expect(screen.getByText('$10,000.00')).toBeTruthy();
    expect(screen.getByText('$2,500.00')).toBeTruthy();
    expect(screen.getByText('$7,500.00')).toBeTruthy();
    expect(screen.getByTestId('finances-cited-clause').textContent).toContain('Section 4.2');
  });

  it('always shows Approve release, disabled until wired', () => {
    render(<RestrictionReleaseBlockView block={block} />);
    const button = screen.getByRole('button', { name: 'Approve release' }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
  });

  it('approves only on click, with the block', () => {
    const onApprove = vi.fn();
    render(<RestrictionReleaseBlockView block={block} onApprove={onApprove} />);
    expect(onApprove).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Approve release' }));
    expect(onApprove).toHaveBeenCalledWith(block);
  });
});
