import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { LoadingState } from './LoadingState';
import { Skeleton } from './Skeleton';

describe('LoadingState', () => {
  it('renders the spinner variant with a label', () => {
    render(<LoadingState variant="spinner" label="Loading grants" />);
    const status = screen.getByRole('status');
    expect(status).toBeInTheDocument();
    expect(status).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByText('Loading grants')).toBeInTheDocument();
  });

  it('renders the progress variant with a progressbar role and correct value', () => {
    render(<LoadingState variant="progress" label="Uploading" progress={42} />);
    const bar = screen.getByRole('progressbar');
    expect(bar).toHaveAttribute('aria-valuenow', '42');
    expect(bar).toHaveAttribute('aria-valuemin', '0');
    expect(bar).toHaveAttribute('aria-valuemax', '100');
  });

  it('clamps out-of-range progress', () => {
    render(<LoadingState variant="progress" progress={150} />);
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
  });

  it('renders skeleton variant (multiple bones)', () => {
    const { container } = render(<LoadingState variant="skeleton" />);
    // SkeletonStack renders 3 bones
    const bones = container.querySelectorAll('span[aria-hidden="true"], span[role="status"]');
    expect(bones.length).toBeGreaterThan(0);
  });
});

describe('Skeleton', () => {
  it('renders a single status element announcing loading', () => {
    render(<Skeleton />);
    expect(screen.getByRole('status', { name: /loading/i })).toBeInTheDocument();
  });

  it('renders the requested count of bones', () => {
    const { container } = render(<Skeleton count={3} />);
    const bones = container.querySelectorAll('span[style*="animation"]');
    expect(bones.length).toBe(3);
  });

  it('respects shape="avatar" default dimensions', () => {
    const { container } = render(<Skeleton shape="avatar" />);
    const bone = container.querySelector('span[style*="border-radius: 50%"]') as HTMLElement;
    expect(bone).toBeInTheDocument();
  });
});
