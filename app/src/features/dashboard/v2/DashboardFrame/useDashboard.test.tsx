import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import useDashboard from './useDashboard';

const mockNavigate = vi.fn();

vi.mock('react-router', () => ({
  useNavigate: () => mockNavigate,
}));

vi.mock('@contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u1', email: 'dishant@mindlight.studio' }, signOut: vi.fn() }),
}));

vi.mock('@contexts/UnsavedChangesContext', () => ({
  useUnsavedChanges: () => ({ unsavedItems: [] }),
}));

function DualUserMenuHarness() {
  const { userMenuOpen, setUserMenuOpen, userMenuRef } = useDashboard();

  return (
    <div>
      <button type="button" data-testid="outside-button">
        Outside
      </button>
      <div data-testid="state-probe" data-open={String(userMenuOpen)} />
      <div ref={userMenuRef} data-user-menu-root="true" data-testid="desktop-menu-root">
        <button type="button" onClick={() => setUserMenuOpen(true)}>
          Open desktop menu
        </button>
        {userMenuOpen ? (
          <button type="button" data-testid="desktop-workspace-option">
            Pacific Harbor
          </button>
        ) : null}
      </div>
      <div ref={userMenuRef} data-user-menu-root="true" data-testid="phone-menu-root">
        <button type="button">Phone trigger</button>
      </div>
    </div>
  );
}

function SingleRefFallbackHarness() {
  const { userMenuOpen, setUserMenuOpen, userMenuRef } = useDashboard();

  return (
    <div>
      <button type="button" data-testid="outside-fallback">
        Outside
      </button>
      <div data-testid="fallback-probe" data-open={String(userMenuOpen)} />
      <div ref={userMenuRef} data-testid="single-ref-root">
        <button type="button" onClick={() => setUserMenuOpen(true)}>
          Open single menu
        </button>
        {userMenuOpen ? <span data-testid="inside-single-menu">Inside</span> : null}
      </div>
    </div>
  );
}

describe('useDashboard outside-click handling', () => {
  it('keeps the desktop user menu open on mousedown even when a phoneBar menu shares userMenuRef', () => {
    render(<DualUserMenuHarness />);

    fireEvent.click(screen.getByRole('button', { name: 'Open desktop menu' }));
    expect(screen.getByTestId('state-probe')).toHaveAttribute('data-open', 'true');

    const workspaceOption = screen.getByTestId('desktop-workspace-option');
    fireEvent.mouseDown(workspaceOption);
    expect(screen.getByTestId('state-probe')).toHaveAttribute('data-open', 'true');

    fireEvent.mouseDown(screen.getByTestId('outside-button'));
    expect(screen.getByTestId('state-probe')).toHaveAttribute('data-open', 'false');
  });

  it('closes when clicking outside a single menu ref without data-user-menu-root', () => {
    render(<SingleRefFallbackHarness />);

    fireEvent.click(screen.getByRole('button', { name: 'Open single menu' }));
    expect(screen.getByTestId('fallback-probe')).toHaveAttribute('data-open', 'true');

    fireEvent.mouseDown(screen.getByTestId('inside-single-menu'));
    expect(screen.getByTestId('fallback-probe')).toHaveAttribute('data-open', 'true');

    fireEvent.mouseDown(screen.getByTestId('outside-fallback'));
    expect(screen.getByTestId('fallback-probe')).toHaveAttribute('data-open', 'false');
  });
});
