import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { GoogleSignInButton } from './GoogleSignInButton';

describe('GoogleSignInButton', () => {
  it('renders Continue with Google and invokes onClick when enabled', () => {
    const onClick = vi.fn();
    render(<GoogleSignInButton disabled={false} onClick={onClick} />);

    const btn = screen.getByRole('button', { name: /Continue with Google/i });
    expect(btn).toBeEnabled();
    fireEvent.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('disables the button when disabled is true', () => {
    const onClick = vi.fn();
    render(<GoogleSignInButton disabled onClick={onClick} />);

    expect(screen.getByRole('button', { name: /Continue with Google/i })).toBeDisabled();
  });
});
