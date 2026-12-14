import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PhilMessageStructuredActions } from './PhilMessageStructuredActions';
import type { PhilMessage } from '../types';

vi.mock('@api', () => ({
  integrationsApi: {
    getConnectorReadiness: vi.fn().mockResolvedValue({ byProvider: {} }),
    setConnectorCustody: vi.fn().mockResolvedValue({ ok: true }),
    syncConnector: vi.fn().mockResolvedValue({ data: { status: 'synced' } }),
  },
}));

describe('PhilMessageStructuredActions connector stack rendering', () => {
  it('renders both branded Connect cards for a platform_connector_stack draftAction', async () => {
    const msg: PhilMessage = {
      role: 'assistant',
      content: 'I pulled up Submittable and QuickBooks below.',
      draftAction: {
        kind: 'platform_connector_stack',
        connectStackUrl:
          'https://mindlight.studio/dashboard?connectStack=submittable:adopted,quickbooks:mirrored',
        stack: [
          {
            providerKey: 'submittable',
            providerName: 'Submittable',
            domain: 'submittable.com',
            authMode: 'browser_login',
            custody: 'adopted',
          },
          {
            providerKey: 'quickbooks',
            providerName: 'QuickBooks Online',
            domain: 'qbo.intuit.com',
            authMode: 'oauth',
            custody: 'mirrored',
          },
        ],
      },
    };

    render(
      <PhilMessageStructuredActions
        msg={msg}
        nonprofitId="np-1"
        conversationId="conv-1"
        userId="user-1"
        userEmail="ed@nonprofit.org"
        userName="Jordan"
        allowSubmit
      />,
    );

    await waitFor(() => {
      expect(screen.getByTestId('phil-connector-stack-card')).toBeInTheDocument();
    });
    expect(screen.getByTestId('phil-stack-row-submittable')).toBeInTheDocument();
    expect(screen.getByTestId('phil-stack-row-quickbooks')).toBeInTheDocument();
    expect(screen.getByText('Submittable')).toBeInTheDocument();
    expect(screen.getByText('QuickBooks Online')).toBeInTheDocument();
  });
});
