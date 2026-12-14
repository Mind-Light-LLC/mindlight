import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const apiList = vi.hoisted(() => vi.fn());
const apiUpdate = vi.hoisted(() => vi.fn());
const apiUpload = vi.hoisted(() => vi.fn());
const fetchProfile = vi.hoisted(() => vi.fn());
const alertDialog = vi.hoisted(() => vi.fn());
const toastSuccess = vi.hoisted(() => vi.fn());
const toastError = vi.hoisted(() => vi.fn());

const authState = vi.hoisted(() => ({
  user: {
    id: 'User-123',
    email: 'maya@mindlight.studio',
    user_metadata: {
      full_name: 'Maya Ortiz',
      picture: 'https://lh3.googleusercontent.com/a/maya-oauth',
    } as Record<string, unknown>,
  } as {
    id?: string;
    email?: string | null;
    user_metadata?: Record<string, unknown>;
  } | null,
}));

vi.mock('@api/client', () => ({
  api: {
    list: (...args: unknown[]) => apiList(...args),
    update: (...args: unknown[]) => apiUpdate(...args),
    upload: (...args: unknown[]) => apiUpload(...args),
  },
}));

vi.mock('@contexts/AuthContext', () => ({
  useAuth: () => authState,
}));

vi.mock('@contexts/UserProfileContext', () => ({
  useProfile: () => ({ fetchProfile }),
}));

vi.mock('@components/ui/AlertDialog', () => ({
  useAlertDialog: () => alertDialog,
}));

vi.mock('@components/ui/Toast', () => ({
  useToast: () => ({
    success: toastSuccess,
    error: toastError,
    info: vi.fn(),
    warning: vi.fn(),
  }),
}));

import { useMyProfileSection } from './useMyProfileSection';

describe('useMyProfileSection', () => {
  beforeEach(() => {
    apiList.mockReset();
    apiUpdate.mockReset();
    apiUpload.mockReset();
    fetchProfile.mockReset().mockResolvedValue({});
    alertDialog.mockReset();
    toastSuccess.mockReset();
    toastError.mockReset();
    authState.user = {
      id: 'User-123',
      email: 'maya@mindlight.studio',
      user_metadata: {
        full_name: 'Maya Ortiz',
        picture: 'https://lh3.googleusercontent.com/a/maya-oauth',
      },
    };
  });

  it('hydrates OAuth picture when row.avatar_url is empty and saves only real profiles columns', async () => {
    apiList.mockResolvedValue({
      data: [
        {
          id: 'User-123',
          full_name: 'Maya Ortiz',
          email: 'maya@mindlight.studio',
          phone: '(510) 555-0199',
          job_title: 'Director',
          avatar_url: null,
        },
      ],
      error: null,
    });
    apiUpdate.mockResolvedValue({ data: { id: 'User-123' }, error: null });

    const { result } = renderHook(() => useMyProfileSection());
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.profile.avatar_url).toBe(
      'https://lh3.googleusercontent.com/a/maya-oauth',
    );
    expect(result.current.isDirty).toBe(false);

    act(() => {
      result.current.handleChange('job_title', 'Executive Director');
      result.current.handleChange('department', 'Operations');
      result.current.handleChange('emergency_contact_name', 'Alex Ortiz');
    });
    expect(result.current.isDirty).toBe(true);

    await act(async () => {
      await result.current.handleSave();
    });

    expect(apiUpdate).toHaveBeenCalledTimes(1);
    expect(apiUpdate).toHaveBeenCalledWith('profiles', 'User-123', {
      full_name: 'Maya Ortiz',
      phone: '(510) 555-0199',
      job_title: 'Executive Director',
      avatar_url: 'https://lh3.googleusercontent.com/a/maya-oauth',
    });
    const sentPayload = apiUpdate.mock.calls[0]?.[2] as Record<string, unknown>;
    expect(sentPayload).not.toHaveProperty('department');
    expect(sentPayload).not.toHaveProperty('birth_date');
    expect(sentPayload).not.toHaveProperty('emergency_contact_name');
    expect(sentPayload).not.toHaveProperty('emergency_contact_phone');

    expect(toastSuccess).toHaveBeenCalledWith('Profile saved.');
    expect(fetchProfile).toHaveBeenCalledWith('User-123', { silent: true });
    expect(result.current.isDirty).toBe(false);
    expect(alertDialog).not.toHaveBeenCalled();
  });

  it('throws and surfaces PostgREST error objects when api.update returns { error } on save', async () => {
    apiList.mockResolvedValue({
      data: [{ id: 'User-123', full_name: 'Maya Ortiz', avatar_url: '' }],
      error: null,
    });
    apiUpdate.mockResolvedValue({
      data: null,
      error: { message: 'Could not find column in schema cache', code: 'PGRST204' },
    });

    const { result } = renderHook(() => useMyProfileSection());
    await waitFor(() => expect(result.current.loading).toBe(false));

    act(() => {
      result.current.handleChange('full_name', 'Maya R. Ortiz');
    });

    await act(async () => {
      await result.current.handleSave();
    });

    expect(toastSuccess).not.toHaveBeenCalled();
    expect(fetchProfile).not.toHaveBeenCalled();
    expect(result.current.isDirty).toBe(true);
    expect(alertDialog).toHaveBeenCalledWith({
      title: 'Save failed',
      message: 'Failed to save profile: Could not find column in schema cache',
      variant: 'error',
    });
  });

  it('checks api.update errors on avatar crop upload and avatar removal', async () => {
    apiList.mockResolvedValue({
      data: [
        {
          id: 'User-123',
          full_name: 'Maya Ortiz',
          avatar_url: 'https://cdn.example/existing.webp',
        },
      ],
      error: null,
    });
    apiUpload.mockResolvedValue({
      url: 'https://cdn.example/avatars/user-123/profile.webp',
      error: null,
    });
    apiUpdate
      .mockResolvedValueOnce({
        data: null,
        error: { message: 'RLS policy blocked update' },
      })
      .mockResolvedValueOnce({
        data: null,
        error: { message: 'Database unavailable' },
      });

    const { result } = renderHook(() => useMyProfileSection());
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.handleCropComplete(new Blob(['img'], { type: 'image/webp' }));
    });
    expect(alertDialog).toHaveBeenCalledWith({
      title: 'Upload failed',
      message: 'Failed to upload avatar: RLS policy blocked update',
      variant: 'error',
    });
    expect(result.current.profile.avatar_url).toBe('https://cdn.example/existing.webp');

    alertDialog.mockClear();
    await act(async () => {
      await result.current.removeAvatar();
    });
    expect(alertDialog).toHaveBeenCalledWith({
      title: 'Something went wrong',
      message: 'Database unavailable',
      variant: 'error',
    });
    expect(result.current.profile.avatar_url).toBe('https://cdn.example/existing.webp');
  });
});
