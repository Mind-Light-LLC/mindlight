import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Household } from '@api/domains/cases';
import { SendVerificationLinkModal } from './SendVerificationLinkModal';

const stageLinkMock = vi.fn();

vi.mock('@api/domains/eligibilityVerification', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@api/domains/eligibilityVerification')>();
  return {
    ...actual,
    stageVerificationLinkRequest: (...args: unknown[]) => stageLinkMock(...args),
  };
});

const HOUSEHOLDS: Household[] = [
  {
    id: 'hh-1',
    nonprofitId: 'np-1',
    displayName: 'Navarro Household',
    headPersonId: 'person-navarro',
    declaredSize: 3,
    city: 'Oakland',
    state: 'CA',
    postalCode: '94607',
    restricted: false,
    createdAt: '2026-11-01T00:00:00Z',
    updatedAt: '2026-11-01T00:00:00Z',
  },
  {
    id: 'hh-conf',
    nonprofitId: 'np-1',
    displayName: 'Confidential Household',
    headPersonId: 'person-conf',
    declaredSize: 2,
    city: 'Oakland',
    state: 'CA',
    postalCode: '94607',
    restricted: true,
    createdAt: '2026-11-01T00:00:00Z',
    updatedAt: '2026-11-01T00:00:00Z',
  },
];

beforeEach(() => {
  vi.clearAllMocks();
});

describe('SendVerificationLinkModal', () => {
  it('renders an accessible Modal dialog and stages a 64-char SHA-256 hashed link request', async () => {
    stageLinkMock.mockResolvedValue({ data: { id: 'req-1' }, error: null });
    const onClose = vi.fn();
    const onStaged = vi.fn();

    render(
      <SendVerificationLinkModal
        isOpen
        onClose={onClose}
        nonprofitId="np-1"
        households={HOUSEHOLDS}
        onStaged={onStaged}
      />,
    );

    const dialog = screen.getByRole('dialog', { name: /Send verification link/i });
    expect(dialog).toHaveAttribute('aria-modal', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'Stage verification link' }));

    await waitFor(() => expect(stageLinkMock).toHaveBeenCalledTimes(1));
    const arg = stageLinkMock.mock.calls[0][0] as {
      nonprofitId: string;
      personId: string;
      householdId: string | null;
      documentKind: string;
      label: string;
      linkTokenSha256: string;
      linkExpiresAt: string;
    };
    expect(arg.nonprofitId).toBe('np-1');
    expect(arg.personId).toBe('person-navarro');
    expect(arg.householdId).toBe('hh-1');
    expect(arg.documentKind).toBe('income_verification');
    expect(arg.linkTokenSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(Number.isFinite(Date.parse(arg.linkExpiresAt))).toBe(true);
    expect(onStaged).toHaveBeenCalledWith(arg.linkTokenSha256);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('displays neutral-sender and no-Wallet-pass safeguard when an assigned confidential case is chosen', () => {
    render(
      <SendVerificationLinkModal
        isOpen
        onClose={vi.fn()}
        nonprofitId="np-1"
        households={HOUSEHOLDS}
        prefill={{ householdId: 'hh-conf', personId: 'person-conf' }}
      />,
    );

    expect(screen.getByRole('note')).toHaveTextContent(
      'Confidential case: neutral sender used. Confidential households never get a Wallet pass.',
    );
  });
});
