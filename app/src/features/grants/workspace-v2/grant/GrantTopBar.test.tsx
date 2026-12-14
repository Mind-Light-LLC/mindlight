import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { GrantTopBar } from './GrantTopBar';

describe('GrantTopBar', () => {
  it('renders breadcrumbs, deadline pill, status, and invokes onBack', () => {
    const onBack = vi.fn();
    render(
      <GrantTopBar
        title="Polk Bros. Foundation"
        activeStageLabel="Questions"
        deadlinePill="Due Jan 14 (31d)"
        statusLabel="Drafting"
        onBack={onBack}
      />,
    );
    expect(screen.getByRole('heading', { name: 'Polk Bros. Foundation' })).toBeInTheDocument();
    expect(screen.getByText('Questions')).toBeInTheDocument();
    expect(screen.getByText('Due Jan 14 (31d)')).toBeInTheDocument();
    expect(screen.getByText('Drafting')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Back to portfolio' }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});
