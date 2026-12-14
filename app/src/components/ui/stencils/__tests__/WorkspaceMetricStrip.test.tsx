import React from 'react';
import { render, screen } from '@testing-library/react';
import { Calendar, DollarSign, FileText, Users } from 'lucide-react';
import { describe, expect, it } from 'vitest';
import { WorkspaceMetricStrip } from '../WorkspaceMetricStrip';

describe('WorkspaceMetricStrip', () => {
  it('renders up to maxItems=4 StatTiles and preserves honest null values', () => {
    render(
      <WorkspaceMetricStrip
        accent="#f4703a"
        items={[
          { id: 'tickets', icon: Users, label: 'Tickets sold', value: '40 of 120' },
          { id: 'gross', icon: DollarSign, label: 'Gross receipts', value: '$12,400' },
          { id: 'days', icon: Calendar, label: 'Days remaining', value: 14 },
          { id: 'sponsor', icon: FileText, label: 'Sponsorships', value: null },
          { id: 'extra', icon: Users, label: 'Overflow item', value: 99 },
        ]}
      />,
    );

    expect(screen.getByTestId('workspace-metric-strip')).toBeInTheDocument();
    expect(screen.getByText('Tickets sold')).toBeInTheDocument();
    expect(screen.getByText('40 of 120')).toBeInTheDocument();
    expect(screen.getByText('No data yet')).toBeInTheDocument();
    expect(screen.queryByText('Overflow item')).not.toBeInTheDocument();
  });

  it('returns null when items is empty and supports strip density', () => {
    const { container, rerender } = render(<WorkspaceMetricStrip items={[]} />);
    expect(container.firstChild).toBeNull();

    rerender(
      <WorkspaceMetricStrip
        density="strip"
        loading={true}
        items={[{ id: 'm1', icon: Users, label: 'Members', value: 12 }]}
      />,
    );
    expect(screen.getByText('Members')).toBeInTheDocument();
  });
});
