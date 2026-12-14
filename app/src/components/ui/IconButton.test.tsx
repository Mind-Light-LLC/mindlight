import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { X, Trash2 } from 'lucide-react';
import { IconButton } from './IconButton';

describe('IconButton', () => {
  it('renders a button with the required aria-label', () => {
    render(<IconButton icon={X} aria-label="Close modal" />);
    const button = screen.getByRole('button', { name: /close modal/i });
    expect(button).toBeInTheDocument();
    expect(button.tagName).toBe('BUTTON');
    expect(button).toHaveAttribute('type', 'button');
  });

  it('fires onClick when clicked and not disabled', () => {
    const onClick = vi.fn();
    render(<IconButton icon={X} aria-label="Close" onClick={onClick} />);
    fireEvent.click(screen.getByRole('button'));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('does not fire onClick when disabled', () => {
    const onClick = vi.fn();
    render(<IconButton icon={X} aria-label="Close" onClick={onClick} disabled />);
    const button = screen.getByRole('button');
    expect(button).toBeDisabled();
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('reflects active state via aria-pressed', () => {
    render(<IconButton icon={X} aria-label="Toggle" active />);
    expect(screen.getByRole('button')).toHaveAttribute('aria-pressed', 'true');
  });

  it('renders a router Link when `to` is provided', () => {
    render(
      <MemoryRouter>
        <IconButton icon={Trash2} aria-label="Go home" to="/home" />
      </MemoryRouter>,
    );
    const link = screen.getByRole('link', { name: /go home/i });
    expect(link).toBeInTheDocument();
    expect(link).toHaveAttribute('href', '/home');
  });

  it('renders a plain anchor when `href` is provided without `to`', () => {
    render(
      <IconButton icon={X} aria-label="External" href="https://example.com" target="_blank" />,
    );
    const link = screen.getByRole('link', { name: /external/i });
    expect(link).toHaveAttribute('href', 'https://example.com');
    expect(link).toHaveAttribute('target', '_blank');
  });

  it('applies size dimensions (sm -> 32px box)', () => {
    render(<IconButton icon={X} aria-label="Small" size="sm" />);
    const button = screen.getByRole('button');
    expect(button).toHaveStyle({ width: '32px', height: '32px' });
  });

  it('respects a circle shape', () => {
    render(<IconButton icon={X} aria-label="Round" shape="circle" />);
    expect(screen.getByRole('button')).toHaveStyle({ borderRadius: '50%' });
  });
});
