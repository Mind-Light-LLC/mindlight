import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PillarsReviewSection } from './PillarsReviewSection';

describe('PillarsReviewSection', () => {
  it('explains an empty pillar list in plain language', () => {
    render(<PillarsReviewSection pillars={[]} states={{}} onDecision={vi.fn()} onEdit={vi.fn()} />);
    expect(screen.getByText(/preparing your mission/i)).toBeInTheDocument();
    expect(screen.queryByText(/starter Ledger/i)).toBeNull();
    expect(screen.queryByText(/bootstrap/i)).toBeNull();
  });
});
