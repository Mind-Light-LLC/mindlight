import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import AuthTrustFooter from './AuthTrustFooter';

const renderFooter = (variant: 'login' | 'signup') =>
  render(
    <MemoryRouter>
      <AuthTrustFooter variant={variant} />
    </MemoryRouter>,
  );

describe('AuthTrustFooter', () => {
  // Removed from sign-in 2026-08-04: a returning user already has a stored
  // locale, so the switcher was re-asking an answered question on the screen
  // that should be one field and a button.
  it('does not offer a language switcher on sign-in', () => {
    renderFooter('login');
    expect(screen.queryByRole('combobox', { name: /language/i })).toBeNull();
  });

  it('keeps the language switcher on sign-up, where no preference exists yet', () => {
    renderFooter('signup');
    expect(screen.getByRole('combobox', { name: /language/i })).toBeInTheDocument();
  });

  it('keeps the trust row on both variants', () => {
    renderFooter('login');
    expect(screen.getByText('Encrypted')).toBeInTheDocument();
  });
});
