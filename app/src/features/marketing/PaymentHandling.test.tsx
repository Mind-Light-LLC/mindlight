import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import PaymentHandling from './PaymentHandling';

vi.mock('@components/ui/layout/Navbar', () => ({ default: () => <nav data-testid="navbar" /> }));
vi.mock('./payment-handling/PaymentScene', () => ({ default: () => null }));
vi.mock('./payment-handling/PaymentSection', () => ({
  default: ({ title }: { title?: string }) => <div>{title}</div>,
}));

describe('PaymentHandling', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe = vi.fn();
        unobserve = vi.fn();
        disconnect = vi.fn();
      },
    );
  });

  it('renders the capital routing hero, navbar, and pricing CTA', () => {
    render(
      <MemoryRouter>
        <PaymentHandling />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('navbar')).toBeTruthy();
    expect(screen.getByText(/capital routing/i)).toBeTruthy();
    expect(screen.getByRole('link', { name: /VIEW PRICING/i }).getAttribute('href')).toBe(
      '/pricing',
    );
  });
});
