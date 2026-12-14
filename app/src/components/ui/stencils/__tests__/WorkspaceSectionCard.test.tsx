import React from 'react';
import { render, screen } from '@testing-library/react';
import { FileText } from 'lucide-react';
import { describe, expect, it, vi } from 'vitest';
import { WorkspaceSectionCard } from '../WorkspaceSectionCard';

describe('WorkspaceSectionCard', () => {
  it('renders header, actions, body, footer, and DR-006 loading/error states', () => {
    const onRetry = vi.fn();
    const { rerender } = render(
      <WorkspaceSectionCard
        title="Upcoming obligations"
        subtitle="Deadlines and reports required by active grant awards."
        icon={FileText}
        badge={<span>2 due</span>}
        actions={<button type="button">Filter</button>}
        footer={<span>Synced from award terms</span>}
        accent="#9B59B6"
      >
        <p>Q3 narrative report due Nov 15</p>
      </WorkspaceSectionCard>,
    );

    expect(screen.getByRole('heading', { name: 'Upcoming obligations' })).toBeInTheDocument();
    expect(screen.getByText('Q3 narrative report due Nov 15')).toBeInTheDocument();
    expect(screen.getByText('Synced from award terms')).toBeInTheDocument();

    rerender(<WorkspaceSectionCard title="Upcoming obligations" state="loading" />);
    expect(screen.getByLabelText('Loading Upcoming obligations')).toBeInTheDocument();

    rerender(
      <WorkspaceSectionCard
        title="Upcoming obligations"
        state="error"
        errorMessage="Failed to read obligations."
        onRetry={onRetry}
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Failed to read obligations.');
  });
});
