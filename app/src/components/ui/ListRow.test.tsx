import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ListRow } from './ListRow';

describe('ListRow', () => {
  it('renders title and subtitle', () => {
    render(<ListRow title="Jane Doe" subtitle="jane@example.com" />);
    expect(screen.getByText('Jane Doe')).toBeInTheDocument();
    expect(screen.getByText('jane@example.com')).toBeInTheDocument();
  });

  it('renders a status Badge when status is provided', () => {
    render(<ListRow title="X" status={{ variant: 'success', label: 'Active' }} />);
    expect(screen.getByRole('status')).toHaveTextContent('Active');
  });

  it('renders metadata entries with label and value', () => {
    render(
      <ListRow
        title="Acme"
        metadata={[
          { label: 'Total', value: '$1,234' },
          { label: 'Last gift', value: 'Apr 10' },
        ]}
      />,
    );
    expect(screen.getByText('Total')).toBeInTheDocument();
    expect(screen.getByText('$1,234')).toBeInTheDocument();
    expect(screen.getByText('Last gift')).toBeInTheDocument();
  });

  it('renders as a button and fires onClick when interactive', () => {
    const onClick = vi.fn();
    render(<ListRow title="Click me" onClick={onClick} />);
    const btn = screen.getByRole('button', { name: /click me/i });
    fireEvent.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('reflects selected via aria-pressed on the button', () => {
    render(<ListRow title="Selected" selected onClick={() => {}} />);
    expect(screen.getByRole('button')).toHaveAttribute('aria-pressed', 'true');
  });

  it('renders trailing and leading slots', () => {
    render(
      <ListRow
        title="With slots"
        leading={<span data-testid="avatar">A</span>}
        trailing={<button>More</button>}
      />,
    );
    expect(screen.getByTestId('avatar')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /more/i })).toBeInTheDocument();
  });
});
