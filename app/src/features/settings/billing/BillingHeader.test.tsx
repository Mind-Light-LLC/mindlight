import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BillingHeader } from './BillingHeader';

describe('BillingHeader', () => {
  afterEach(cleanup);

  it('resolves Harbor Civic Arts built-in logo via resolveOrgLogoUrl and shows Manage on Stripe for paid plans', () => {
    const onManage = vi.fn();
    render(
      <BillingHeader
        nonprofit={{
          id: 'harbor-civic-arts-youth',
          name: 'Harbor Civic Arts & Youth Center',
          logo_url: null,
        }}
        planTier="plus"
        onManage={onManage}
        isRedirecting={false}
      />,
    );

    const img = screen.getByAltText('Harbor Civic Arts & Youth Center logo');
    expect(img.getAttribute('src')).toContain('data:image/svg+xml');
    expect(screen.getByText('Admins only')).toBeInTheDocument();
    expect(screen.getByText(/Workspace on the Plus plan/)).toBeInTheDocument();

    const manageBtn = screen.getByRole('button', { name: /Manage on Stripe/i });
    expect(manageBtn).toBeEnabled();
    fireEvent.click(manageBtn);
    expect(onManage).toHaveBeenCalledTimes(1);
  });

  it('falls back to workspace monogram on free plans and hides Manage on Stripe', () => {
    const { rerender } = render(
      <BillingHeader
        nonprofit={{ name: '   ', logo_url: '' }}
        planTier="free"
        onManage={vi.fn()}
        isRedirecting={false}
      />,
    );

    expect(screen.getByText('Your workspace')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Manage on Stripe/i })).toBeNull();

    rerender(
      <BillingHeader
        nonprofit={{ name: 'Riverbend Kitchen', logo_url: 'https://cdn.example/rb.png' }}
        planTier="verified"
        onManage={vi.fn()}
        isRedirecting
      />,
    );
    expect(screen.getByAltText('Riverbend Kitchen logo')).toHaveAttribute(
      'src',
      'https://cdn.example/rb.png',
    );
    expect(screen.getByRole('button', { name: /Manage on Stripe/i })).toBeDisabled();
  });
});
