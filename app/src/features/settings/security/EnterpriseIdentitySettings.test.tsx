import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const { get, start, verify, success, warning, error } = vi.hoisted(() => ({
  get: vi.fn(),
  start: vi.fn(),
  verify: vi.fn(),
  success: vi.fn(),
  warning: vi.fn(),
  error: vi.fn(),
}));

vi.mock('@api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  enterpriseIdentityApi: { get, start, verify },
}));

vi.mock('@components/ui/Toast', () => ({
  useToast: () => ({ success, warning, error }),
}));

import { EnterpriseIdentitySettings } from './EnterpriseIdentitySettings';

const DOMAIN = {
  id: 'domain-1',
  domain: 'example.org',
  provider_kind: 'microsoft_entra',
  verification_token: 'mlv_abc',
  verified_at: null,
  require_sso: false,
  default_role: 'viewer',
  updated_at: '2026-09-07T00:00:00Z',
};

describe('EnterpriseIdentitySettings', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    get.mockResolvedValue({ domain: DOMAIN });
  });
  afterEach(cleanup);

  it('shows the exact dedicated DNS host and TXT value', async () => {
    render(<EnterpriseIdentitySettings nonprofitId="org-1" />);
    expect(await screen.findByText('_mindlight-verification.example.org')).toBeTruthy();
    expect(screen.getByText('mindlight-verification=mlv_abc')).toBeTruthy();
  });

  it('keeps a propagation miss retryable and confirms a later match', async () => {
    verify
      .mockResolvedValueOnce({ status: 'not_found', checkedAt: '2026-09-07T00:01:00Z' })
      .mockResolvedValueOnce({ status: 'verified', checkedAt: '2026-09-07T00:02:00Z' });
    render(<EnterpriseIdentitySettings nonprofitId="org-1" />);
    const button = await screen.findByRole('button', { name: 'Verify domain' });
    fireEvent.click(button);
    await waitFor(() => expect(warning).toHaveBeenCalled());
    fireEvent.click(button);
    await waitFor(() => expect(success).toHaveBeenCalledWith('Domain ownership verified.'));
    expect(screen.getByText('Verified')).toBeTruthy();
  });

  it('renders a failed read as an error with retry', async () => {
    get.mockRejectedValueOnce(new Error('offline'));
    render(<EnterpriseIdentitySettings nonprofitId="org-1" />);
    expect(
      await screen.findByText('Enterprise sign-in settings could not be loaded.'),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: /try again/i })).toBeTruthy();
  });
});
