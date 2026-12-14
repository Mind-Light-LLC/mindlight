import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Check, Clock } from 'lucide-react';
import { Badge } from './Badge';

describe('Badge', () => {
  it('renders children as a status element by default', () => {
    render(<Badge>Active</Badge>);
    const el = screen.getByRole('status');
    expect(el).toHaveTextContent('Active');
    expect(el).toHaveAttribute('data-variant', 'neutral');
  });

  it('applies variant via data-variant for styling hooks', () => {
    render(<Badge variant="success">Approved</Badge>);
    expect(screen.getByRole('status')).toHaveAttribute('data-variant', 'success');
  });

  it('renders an icon when provided (and not in dot mode)', () => {
    const { container } = render(
      <Badge variant="success" icon={Check}>
        Done
      </Badge>,
    );
    const svg = container.querySelector('svg');
    expect(svg).toBeInTheDocument();
  });

  it('renders a dot instead of the icon when dot=true', () => {
    const { container } = render(
      <Badge variant="warning" icon={Clock} dot>
        Pending
      </Badge>,
    );
    expect(container.querySelector('svg')).not.toBeInTheDocument();
    const dot = container.querySelector('span[aria-hidden="true"]');
    expect(dot).toBeInTheDocument();
  });

  it('honors size prop (xs vs md)', () => {
    const { rerender, container } = render(<Badge size="xs">X</Badge>);
    const small = container.firstElementChild as HTMLElement;
    expect(small).toHaveStyle({ fontSize: '0.65rem' });

    rerender(<Badge size="md">X</Badge>);
    const big = container.firstElementChild as HTMLElement;
    expect(big).toHaveStyle({ fontSize: '0.8rem' });
  });

  it('passes aria-label through', () => {
    render(
      <Badge aria-label="3 unread notifications" variant="danger">
        3
      </Badge>,
    );
    expect(screen.getByRole('status', { name: /3 unread notifications/i })).toBeInTheDocument();
  });
});
