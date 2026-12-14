import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MissionReviewSection } from './MissionReviewSection';

describe('MissionReviewSection', () => {
  it('says a mission draft is not ready yet, without factory words', () => {
    render(
      <MissionReviewSection mission={null} state={null} onDecision={vi.fn()} onEdit={vi.fn()} />,
    );
    expect(screen.getByText(/Phil has not drafted a mission statement yet/i)).toBeInTheDocument();
    expect(screen.queryByText(/bootstrapper/i)).toBeNull();
    expect(screen.queryByText(/Mission Ledger/i)).toBeNull();
  });
});
