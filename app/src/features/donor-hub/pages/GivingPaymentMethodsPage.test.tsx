import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import GivingPaymentMethodsPage from './GivingPaymentMethodsPage';
import type { DonorDonationRow } from '../types';

const makeGift = (overrides: Record<string, unknown>): DonorDonationRow =>
  ({
    id: 'don-1',
    amount: 100,
    status: 'completed',
    created_at: '2026-06-01T00:00:00Z',
    is_recurring: true,
    recurring_interval: 'monthly',
    source: 'every.org',
    integration_source: 'every.org',
    payment_method: 'card',
    gift_type: 'cash',
    nonprofit_id: 'np-1',
    nonprofits: {
      name: 'Oakland Youth Arts',
      logo_url: null,
      ein: '94-1234567',
      mailing_address: null,
    },
    ...overrides,
  }) as unknown as DonorDonationRow;

describe('GivingPaymentMethodsPage', () => {
  it('renders the card and the Open Billing link to /billing (dark default)', () => {
    render(
      <MemoryRouter>
        <GivingPaymentMethodsPage />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: 'Payment methods' })).toBeInTheDocument();
    expect(
      screen.getByText('Saved cards and payment details are managed in Billing.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /open billing/i })).toHaveAttribute('href', '/billing');
    expect(screen.queryByTestId('giving-rail-controls')).toBeNull();
  });

  it('surfaces multi-rail recurring guidance (Every.org, Zeffy, Chariot DAFpay) when livePhilEnabled is true', () => {
    const donations = [
      makeGift({ id: 'd-every', source: 'every.org', integration_source: 'every.org' }),
      makeGift({
        id: 'd-zeffy',
        source: 'zeffy',
        integration_source: 'zeffy',
        nonprofits: {
          name: 'Haven Harbor',
          logo_url: null,
          ein: '94-7654321',
          mailing_address: null,
        },
      }),
      makeGift({
        id: 'd-daf',
        source: 'chariot',
        integration_source: 'dafpay',
        is_recurring: false,
      }),
    ];

    render(
      <MemoryRouter>
        <GivingPaymentMethodsPage donations={donations} livePhilEnabled />
      </MemoryRouter>,
    );

    const railControls = screen.getByTestId('giving-rail-controls');
    expect(railControls).toHaveTextContent('Every.org');
    expect(railControls).toHaveTextContent('Zeffy');
    expect(railControls).toHaveTextContent('Chariot DAFpay');
  });

  it('renders honest empty and error states when livePhilEnabled is true', () => {
    const { rerender } = render(
      <MemoryRouter>
        <GivingPaymentMethodsPage donations={[]} livePhilEnabled />
      </MemoryRouter>,
    );
    expect(screen.getByTestId('giving-rail-empty')).toHaveTextContent(
      'No active recurring gifts or external giving rails on record yet',
    );

    rerender(
      <MemoryRouter>
        <GivingPaymentMethodsPage
          donations={[]}
          livePhilEnabled
          loadError="Unable to load giving rails"
        />
      </MemoryRouter>,
    );
    expect(screen.getByTestId('giving-rail-error')).toHaveTextContent(
      'Unable to load giving rails',
    );
  });
});
