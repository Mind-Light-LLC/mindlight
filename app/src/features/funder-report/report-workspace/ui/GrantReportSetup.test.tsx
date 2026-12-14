import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { GrantReportSetup } from './GrantReportSetup';
import { initialSetup } from './types';

describe('grant report setup', () => {
  it('requires explicit grant award and currency declarations before preparing', () => {
    const prepare = vi.fn();
    render(
      <GrantReportSetup
        fields={initialSetup}
        onChange={vi.fn()}
        onPrepare={prepare}
        onFile={vi.fn()}
        grants={[]}
        disabled={false}
        brandError={false}
      />,
    );
    expect(screen.getByRole('button', { name: 'Prepare draft for review' })).toBeDisabled();
    expect(screen.getByLabelText('Reporting currency')).toHaveTextContent(/choose a currency/i);
    expect(screen.getByLabelText('This is an awarded grant.')).not.toBeChecked();
    expect(prepare).not.toHaveBeenCalled();
  });

  it('does not preserve a currency declaration when the reporting currency changes', () => {
    const change = vi.fn();
    render(
      <GrantReportSetup
        fields={{ ...initialSetup, currency: 'USD', currencyConfirmed: true }}
        onChange={change}
        onPrepare={vi.fn()}
        onFile={vi.fn()}
        grants={[]}
        disabled={false}
        brandError={false}
      />,
    );
    fireEvent.click(screen.getByLabelText('Reporting currency'));
    fireEvent.click(screen.getByRole('option', { name: /^EUR\b/ }));
    expect(change).toHaveBeenCalledWith(
      expect.objectContaining({ currency: 'EUR', currencyConfirmed: false }),
    );
  });

  it('clears Grant A declarations and narrative when the staff member selects Grant B', () => {
    const change = vi.fn();
    render(
      <GrantReportSetup
        fields={{
          ...initialSetup,
          grantId: 'grant-a',
          periodStart: '2026-01-01',
          periodEnd: '2026-03-31',
          recipient: 'Foundation A',
          dueOn: '2026-04-15',
          currency: 'USD',
          awardConfirmed: true,
          currencyConfirmed: true,
          recipientRequirementsConfirmed: true,
          activities: 'Grant A activity',
          challenges: 'Grant A challenge',
        }}
        onChange={change}
        onPrepare={vi.fn()}
        onFile={vi.fn()}
        grants={[
          { id: 'grant-a', title: 'Grant A', funder: 'Foundation A' },
          { id: 'grant-b', title: 'Grant B', funder: 'Foundation B' },
        ]}
        disabled={false}
        brandError={false}
      />,
    );
    fireEvent.click(screen.getByRole('combobox', { name: 'Awarded grant' }));
    fireEvent.click(screen.getByRole('option', { name: /Grant B/ }));
    expect(change).toHaveBeenCalledWith(
      expect.objectContaining({
        grantId: 'grant-b',
        periodStart: '',
        periodEnd: '',
        recipient: '',
        dueOn: '',
        awardConfirmed: false,
        currencyConfirmed: false,
        recipientRequirementsConfirmed: false,
        activities: '',
        challenges: '',
      }),
    );
  });

  it('requires a new instruction acknowledgement when the recipient changes', () => {
    const change = vi.fn();
    render(
      <GrantReportSetup
        fields={{
          ...initialSetup,
          recipient: 'Foundation A',
          recipientRequirementsConfirmed: true,
        }}
        onChange={change}
        onPrepare={vi.fn()}
        onFile={vi.fn()}
        grants={[]}
        disabled={false}
        brandError={false}
      />,
    );
    fireEvent.change(screen.getByLabelText('Recipient'), { target: { value: 'Foundation B' } });
    expect(change).toHaveBeenCalledWith(
      expect.objectContaining({
        recipient: 'Foundation B',
        recipientRequirementsConfirmed: false,
      }),
    );
  });

  it('requires acknowledgement of unavailable branding and supports local logo upload', () => {
    render(
      <GrantReportSetup
        fields={initialSetup}
        onChange={vi.fn()}
        onPrepare={vi.fn()}
        onFile={vi.fn()}
        grants={[]}
        disabled={false}
        brandError
      />,
    );
    expect(screen.getByText(/Organization branding could not be loaded/)).toBeInTheDocument();
    expect(screen.getByLabelText('Use the displayed default report colors.')).not.toBeChecked();
    expect(screen.getByLabelText('Upload a report logo (PNG or JPEG)')).toBeInTheDocument();
  });
});
