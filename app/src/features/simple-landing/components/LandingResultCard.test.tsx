import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FederatedNonprofit } from '@lib/nonprofitFederatedSearch';
import { LandingResultCard } from './LandingResultCard';

vi.mock('@api/client', () => ({ default: {} }));
vi.mock('@api/domains/scout', () => ({ scoutApi: {} }));

afterEach(cleanup);

function organization(overrides: Partial<FederatedNonprofit> = {}): FederatedNonprofit {
  return {
    id: 'nonprofit-one',
    name: 'Rivertown Community Services Foundation',
    ein: '990000101',
    address: '120 River Street',
    city: 'Portland',
    state: 'OR',
    zip: '97201',
    category: 'Community Services',
    description: '',
    logo_url: null,
    website_url: null,
    owner_id: null,
    source: 'propublica',
    is_verified: false,
    total_revenue: null,
    ntee_code: null,
    ...overrides,
  };
}

function show(row: FederatedNonprofit, hasWorkspace = false) {
  const onPick = vi.fn<(row: FederatedNonprofit) => void>();
  render(
    <ul>
      <LandingResultCard row={row} hasWorkspace={hasWorkspace} onPick={onPick} />
    </ul>,
  );
  return onPick;
}

describe('LandingResultCard identity', () => {
  it('keeps the full legal name, location, and known identifier together', () => {
    const row = organization({
      name: 'Northern California Community Health and Family Services Foundation',
    });
    show(row);
    const card = screen.getByRole('button');
    expect(card).toHaveAccessibleName(expect.stringContaining(row.name));
    expect(card).toHaveTextContent('120 River Street, Portland, OR 97201');
    expect(card).toHaveAccessibleName(expect.stringContaining('EIN 99-0000101'));
  });

  it('distinguishes same-name records by identifier and selects the exact requested row', async () => {
    const first = organization();
    const second = organization({ id: 'nonprofit-two', ein: '990000102' });
    const onPick = vi.fn<(row: FederatedNonprofit) => void>();
    const user = userEvent.setup();
    render(
      <ul>
        <LandingResultCard row={first} hasWorkspace={false} onPick={onPick} />
        <LandingResultCard row={second} hasWorkspace={false} onPick={onPick} />
      </ul>,
    );
    expect(screen.getByRole('button', { name: /EIN 99-0000101/ })).toBeVisible();
    await user.click(screen.getByRole('button', { name: /EIN 99-0000102/ }));
    expect(onPick).toHaveBeenCalledExactlyOnceWith(second);
  });

  it.each([null, '', '   '])('does not invent an identifier for %j', (ein) => {
    show(organization({ ein }));
    const card = screen.getByRole('button');
    expect(card).toHaveTextContent('120 River Street, Portland, OR 97201');
    expect(card).not.toHaveTextContent(/EIN|Registration No\./);
    expect(card).toHaveTextContent('Create workspace');
  });

  it('retains category fallback beside the known identifier when location is absent', () => {
    show(organization({ address: '', city: '', state: '', zip: '' }));
    const card = screen.getByRole('button');
    expect(card).toHaveTextContent('Community Services');
    expect(card).toHaveAccessibleName(expect.stringContaining('EIN 99-0000101'));
  });

  it('keeps a name-only record selectable without claiming missing details', async () => {
    const row = organization({
      ein: null,
      address: '',
      city: '',
      state: '',
      zip: '',
      category: '',
    });
    const onPick = show(row);
    await userEvent.setup().click(screen.getByRole('button'));
    expect(onPick).toHaveBeenCalledExactlyOnceWith(row);
    expect(screen.getByRole('button')).not.toHaveTextContent(/EIN|Registration No\./);
  });

  it.each(['990000101', '99-0000101'])('formats the existing US registry identifier %s', (ein) => {
    show(organization({ ein }));
    expect(screen.getByRole('button')).toHaveAccessibleName(
      expect.stringContaining('EIN 99-0000101'),
    );
  });

  it.each(['123456789RR0001', 'CHY123456789', '123456789', '11012345678'])(
    'preserves manual registration %s without claiming an EIN jurisdiction',
    (ein) => {
      show(
        organization({
          source: 'manual',
          ein,
          address: '',
          city: '',
          state: '',
          zip: '',
          category: '',
        }),
      );
      const card = screen.getByRole('button');
      expect(card).toHaveAccessibleName(expect.stringContaining(`Registration No. ${ein}`));
      expect(card).not.toHaveTextContent('EIN');
    },
  );

  it('preserves a saved foreign registration returned by Mind Light search', async () => {
    const row = organization({
      source: 'mindlight',
      name: 'Community Learning Society',
      ein: '123456789RR0001',
      address: 'Toronto, ON',
      city: '',
      state: '',
      zip: '',
      owner_id: 'workspace-owner',
      is_verified: true,
    });
    const onPick = show(row, true);
    const card = screen.getByRole('button', {
      name: /Registration No\. 123456789RR0001.*Join workspace/,
    });
    expect(card).not.toHaveTextContent('EIN');
    await userEvent.setup().click(card);
    expect(onPick).toHaveBeenCalledExactlyOnceWith(row);
  });

  it('renders human-readable country for non-US global records and Registration No.', () => {
    show(
      organization({
        source: 'wikidata',
        name: 'Oxfam GB',
        ein: '202918',
        address: '',
        city: 'Oxford',
        state: '',
        zip: '',
        country: 'GB',
      }),
    );
    const ukCard = screen.getByRole('button', { name: /Oxfam GB/ });
    expect(ukCard).toHaveTextContent('Oxford, United Kingdom');
    expect(ukCard).toHaveTextContent('Registration No. 202918');
    expect(ukCard).not.toHaveTextContent('EIN');
  });

  it('renders city, subdivision, and country for Canadian ROR records without inventing an EIN', () => {
    show(
      organization({
        source: 'ror',
        name: 'Food Banks Canada',
        ein: null,
        address: '',
        city: 'Toronto',
        state: 'ON',
        zip: '',
        country: 'CA',
      }),
    );
    const caCard = screen.getByRole('button', { name: /Food Banks Canada/ });
    expect(caCard).toHaveTextContent('Toronto, ON, Canada');
    expect(caCard).not.toHaveTextContent(/EIN|Registration No\./);
  });

  it('keeps US records free of redundant country suffix', () => {
    show(
      organization({
        source: 'wikidata',
        name: 'Narika',
        ein: '94-3178920',
        address: '',
        city: 'Fremont',
        state: 'CA',
        zip: '',
        country: 'US',
      }),
    );
    const usCard = screen.getByRole('button', { name: /Narika/ });
    expect(usCard).toHaveTextContent('Fremont, CA');
    expect(usCard).not.toHaveTextContent('United States');
    expect(usCard).toHaveTextContent('EIN 94-3178920');
  });

  it.each([
    { hasWorkspace: false, label: 'Create workspace', key: '{Enter}' },
    { hasWorkspace: true, label: 'Join workspace', key: ' ' },
  ])(
    'keeps $label keyboard-operable with one exact-row selection',
    async ({ hasWorkspace, label, key }) => {
      const row = organization();
      const onPick = show(row, hasWorkspace);
      const user = userEvent.setup();
      const card = screen.getByRole('button', { name: new RegExp(label) });
      await user.tab();
      expect(card).toHaveFocus();
      await user.keyboard(key);
      expect(onPick).toHaveBeenCalledExactlyOnceWith(row);
    },
  );
});
