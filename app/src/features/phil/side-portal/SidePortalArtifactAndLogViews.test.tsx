import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  SidePortalArtifactDetailView,
  SidePortalRunLogView,
} from './SidePortalArtifactAndLogViews';

describe('SidePortalArtifactAndLogViews', () => {
  it('renders artifact citations and source link without action setup buttons', () => {
    const onOpenUrl = vi.fn();
    render(
      <SidePortalArtifactDetailView
        artifact={{
          id: 'art-1',
          conversationId: 'c-1',
          conversationTitle: 'CDC Grants',
          title: 'NIOSH Youth Safety Grant',
          subtitle: 'Grants',
          domainLabel: 'Grants',
          accentHex: '#7e22ce',
          timestamp: null,
          citations: ['FY25 Form 990'],
          setupKind: 'grant',
          externalUrl: 'https://www.grants.gov',
        }}
        onOpenUrl={onOpenUrl}
      />,
    );

    expect(screen.getByText(/Cited sources: FY25 Form 990/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Configure Inputs/i })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Open Source Page in New Tab/i }));
    expect(onOpenUrl).toHaveBeenCalledWith('https://www.grants.gov');
  });

  it('renders confirmed-empty state and populated entries in SidePortalRunLogView', () => {
    const { rerender } = render(<SidePortalRunLogView logs={[]} />);
    expect(screen.getByText(/Confirmed empty:/i)).toBeInTheDocument();

    rerender(
      <SidePortalRunLogView
        logs={[
          {
            id: 'r-1',
            conversationTitle: 'Goal Setup',
            timestamp: null,
            summary: 'Verified balances.',
            steps: ['Read operating ledger'],
            citationCount: 2,
          },
        ]}
      />,
    );
    expect(screen.getByText('2 cited')).toBeInTheDocument();
    expect(screen.getByText('[1] Read operating ledger')).toBeInTheDocument();
  });
});
