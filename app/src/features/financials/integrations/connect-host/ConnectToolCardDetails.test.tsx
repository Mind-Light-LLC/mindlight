import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ConnectToolCardDetails } from './ConnectToolCardDetails';

const porting = {
  totalSynced: 1,
  totalSource: 4,
  pct: 25,
  sliceIndex: 1,
  estimatedSlices: 2,
  quarantinedCount: 0,
};

describe('ConnectToolCardDetails', () => {
  it('shows porting progress while a sync is running', () => {
    render(
      <ConnectToolCardDetails
        specKey="quickbooks"
        displayName="QuickBooks"
        isBusy={true}
        isConnected={false}
        porting={porting}
        portingCountLine="1 / 4 records"
        sliceSuffix=" · 20s slice #1 of 2"
        realMetrics={[]}
        readiness={null}
      />,
    );
    expect(
      screen.getByRole('progressbar', { name: 'QuickBooks live porting progress' }),
    ).toHaveStyle({ width: '25%' });
    expect(screen.getByText(/1 \/ 4 records/)).toBeInTheDocument();
  });

  it('shows a synced line once the connection is real', () => {
    render(
      <ConnectToolCardDetails
        specKey="plaid"
        displayName="Your bank"
        isBusy={false}
        isConnected={true}
        porting={{ ...porting, quarantinedCount: 2 }}
        portingCountLine=""
        sliceSuffix=""
        realMetrics={[{ value: '3', label: 'Accounts' }]}
        readiness={null}
      />,
    );
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText('2 flagged for review · 0 silently dropped')).toBeInTheDocument();
    expect(screen.getByText('Connected · Initial sync queued')).toBeInTheDocument();
  });
});
