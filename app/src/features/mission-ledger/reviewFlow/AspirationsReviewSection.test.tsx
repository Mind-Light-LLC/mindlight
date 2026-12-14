import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AspirationsReviewSection } from './AspirationsReviewSection';

describe('AspirationsReviewSection', () => {
  it('explains an empty aspiration list in plain language', () => {
    render(
      <AspirationsReviewSection
        aspirations={[]}
        states={{}}
        onDecision={vi.fn()}
        onEdit={vi.fn()}
      />,
    );
    expect(screen.getByText(/accept the starter mission/i)).toBeInTheDocument();
    expect(screen.queryByText(/starter Ledger/i)).toBeNull();
    expect(screen.queryByText(/bootstrap/i)).toBeNull();
  });
});
