import React from 'react';
import { act, render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router';
import AuthNavigationBridge from './AuthNavigationBridge';

const mockNavigate = vi.fn();
let mockUser: { id: string } | null = null;

vi.mock('@contexts/AuthContext', () => ({
  useAuth: vi.fn(() => ({ user: mockUser })),
}));

vi.mock('react-router', async () => {
  const actual = await vi.importActual<typeof import('react-router')>('react-router');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

const renderBridge = (initialPath = '/map') =>
  render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route path="*" element={<AuthNavigationBridge />} />
      </Routes>
    </MemoryRouter>,
  );

describe('AuthNavigationBridge', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockNavigate.mockReset();
    mockUser = null;
  });

  it('routes signed-out users to /login with the current location in state', () => {
    renderBridge('/organizations/apcc');

    act(() => {
      window.dispatchEvent(new Event('open-auth-modal'));
    });

    expect(mockNavigate).toHaveBeenCalledWith(
      '/login',
      expect.objectContaining({
        replace: false,
        state: expect.objectContaining({
          from: expect.objectContaining({
            pathname: '/organizations/apcc',
          }),
        }),
      }),
    );
  });

  it('does not navigate when already on the login page', () => {
    renderBridge('/login');

    act(() => {
      window.dispatchEvent(new Event('open-auth-modal'));
    });

    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('does not navigate authenticated users away from their current page', () => {
    mockUser = { id: 'user-1' };
    renderBridge('/map');

    act(() => {
      window.dispatchEvent(new Event('open-auth-modal'));
    });

    expect(mockNavigate).not.toHaveBeenCalled();
  });
});
