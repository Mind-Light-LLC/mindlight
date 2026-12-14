/**
 * The tier list a buyer actually chooses from.
 *
 * The behaviour worth pinning is the deductible sentence. It is a legal
 * requirement on the receipt, it is derived from two numbers the organizer set,
 * and getting it wrong is the kind of error nobody notices until a donor's
 * accountant does.
 */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { TicketTypePicker, type TicketType } from './TicketTypePicker';

const tier = (over: Partial<TicketType> = {}): TicketType => ({
  id: 'ga',
  name: 'General Admission',
  price: 150,
  fair_market_value: 60,
  deductible_amount: 90,
  seats_per_ticket: 1,
  ...over,
});

const renderPicker = (types: TicketType[], selectedId: string | null = null) => {
  const onSelect = vi.fn();
  render(<TicketTypePicker ticketTypes={types} selectedId={selectedId} onSelect={onSelect} />);
  return { onSelect };
};

describe('TicketTypePicker', () => {
  it('states what is deductible, which is the number the receipt needs', () => {
    renderPicker([tier()]);
    expect(screen.getByText(/\$90 of this is tax deductible/i)).toBeInTheDocument();
  });

  it('disambiguates CAD on a Canadian org', () => {
    render(
      <TicketTypePicker
        ticketTypes={[tier()]}
        selectedId={null}
        onSelect={vi.fn()}
        org={{ country: 'CA' }}
      />,
    );
    const label = screen.getByText(/of this is tax deductible/i).textContent ?? '';
    expect(label).toContain('CAD');
    expect(label).not.toMatch(/^\$90/);
  });

  it('prefers the stored deductible over recomputing it', () => {
    // deductible_amount is a generated column and stays the source of truth;
    // recomputing would drift the moment the formula changes in one place.
    renderPicker([tier({ price: 150, fair_market_value: 60, deductible_amount: 40 })]);
    expect(screen.getByText(/\$40 of this is tax deductible/i)).toBeInTheDocument();
  });

  it('derives the deductible when the column has not been read back yet', () => {
    renderPicker([tier({ deductible_amount: null })]);
    expect(screen.getByText(/\$90 of this is tax deductible/i)).toBeInTheDocument();
  });

  it('says none is deductible rather than showing a negative', () => {
    // A ticket priced under its own fair market value is a discount, not a
    // negative deduction.
    renderPicker([tier({ price: 25, fair_market_value: 60, deductible_amount: 0 })]);
    expect(screen.getByText(/none of this is tax deductible/i)).toBeInTheDocument();
  });

  it('says nothing about deductions on a free tier', () => {
    renderPicker([tier({ price: 0, fair_market_value: 0, deductible_amount: 0 })]);
    expect(screen.queryByText(/tax deductible/i)).not.toBeInTheDocument();
    expect(screen.getByText('Free')).toBeInTheDocument();
  });

  it('tells the buyer a table admits more than one', () => {
    renderPicker([tier({ id: 't', name: 'Table of Ten', price: 2500, seats_per_ticket: 10 })]);
    expect(screen.getByText(/admits 10/i)).toBeInTheDocument();
  });

  it('does not claim a single seat admits 1', () => {
    renderPicker([tier()]);
    expect(screen.queryByText(/admits 1\b/i)).not.toBeInTheDocument();
  });

  it('reports the selection as a radio group so it is operable and announced', () => {
    renderPicker([tier(), tier({ id: 'vip', name: 'VIP', price: 350 })], 'vip');
    const options = screen.getAllByRole('radio');
    expect(options).toHaveLength(2);
    expect(options[1]).toHaveAttribute('aria-checked', 'true');
    expect(options[0]).toHaveAttribute('aria-checked', 'false');
  });

  it('reports the chosen tier by id, never by price', () => {
    // The server re-resolves the price from this id. Handing back an amount is
    // exactly the shape that would let a buyer set their own.
    const { onSelect } = renderPicker([tier(), tier({ id: 'vip', name: 'VIP', price: 350 })]);
    fireEvent.click(screen.getByRole('radio', { name: /VIP/ }));
    expect(onSelect).toHaveBeenCalledWith('vip');
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it('renders nothing when the event has no tiers', () => {
    const { container } = render(
      <TicketTypePicker ticketTypes={[]} selectedId={null} onSelect={vi.fn()} />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
