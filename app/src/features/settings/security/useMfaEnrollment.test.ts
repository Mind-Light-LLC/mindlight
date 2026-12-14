import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useMfaEnrollment } from './useMfaEnrollment';

const authMocks = vi.hoisted(() => ({
  enrollMfa: vi.fn(),
  verifyMfa: vi.fn(),
  listMfaFactors: vi.fn(),
  unenrollMfa: vi.fn(),
}));
const confirmMock = vi.hoisted(() => vi.fn());
const alertMock = vi.hoisted(() => vi.fn());

vi.mock('@contexts/AuthContext', () => ({
  useAuth: () => authMocks,
}));
vi.mock('@components/ui/ConfirmDialog', () => ({
  useConfirmDialog: () => confirmMock,
}));
vi.mock('@components/ui/AlertDialog', () => ({
  useAlertDialog: () => alertMock,
}));

describe('useMfaEnrollment', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authMocks.listMfaFactors.mockResolvedValue({ totp: [] });
  });

  it('starts in initial step and transitions through enable, verify, and disable', async () => {
    authMocks.enrollMfa.mockResolvedValue({
      id: 'factor-1',
      totp: { qr_code: 'qr-svg', secret: 'SECRET123' },
    });
    authMocks.verifyMfa.mockResolvedValue({});
    authMocks.unenrollMfa.mockResolvedValue({});
    confirmMock.mockResolvedValue(true);

    const { result } = renderHook(() => useMfaEnrollment());
    expect(result.current.step).toBe('initial');

    await act(async () => {
      await result.current.enable();
    });
    expect(result.current.step).toBe('setup');
    expect(result.current.qrCodeData).toBe('qr-svg');
    expect(result.current.secretData).toBe('SECRET123');

    act(() => {
      result.current.setVerifyCode('123456');
    });
    await act(async () => {
      await result.current.verify();
    });
    expect(authMocks.verifyMfa).toHaveBeenCalledWith('factor-1', '123456');
    expect(result.current.step).toBe('active');
    expect(result.current.verifyCode).toBe('');

    await act(async () => {
      await result.current.disable();
    });
    expect(authMocks.unenrollMfa).toHaveBeenCalledWith('factor-1');
    expect(result.current.step).toBe('initial');
  });

  it('hydrates active step when a verified factor already exists and respects cancel on disable', async () => {
    authMocks.listMfaFactors.mockResolvedValue({
      totp: [{ id: 'existing-factor', status: 'verified' }],
    });
    confirmMock.mockResolvedValue(false);

    const { result } = renderHook(() => useMfaEnrollment());
    await waitFor(() => expect(result.current.step).toBe('active'));

    await act(async () => {
      await result.current.disable();
    });
    expect(authMocks.unenrollMfa).not.toHaveBeenCalled();
    expect(result.current.step).toBe('active');
  });

  it('surfaces enrollment errors through alertDialog', async () => {
    authMocks.enrollMfa.mockRejectedValue(new Error('MFA unavailable'));

    const { result } = renderHook(() => useMfaEnrollment());
    await act(async () => {
      await result.current.enable();
    });

    expect(alertMock).toHaveBeenCalledWith({
      title: '2FA enrollment failed',
      message: 'MFA unavailable',
      variant: 'error',
    });
  });
});
