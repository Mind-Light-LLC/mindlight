import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Sparkles } from 'lucide-react';

import { MemoryActionButton } from './MemoryActionButton';

describe('MemoryActionButton', () => {
  it('renders the label and fires onClick', () => {
    const onClick = vi.fn();
    render(<MemoryActionButton label="Confirm" tone="success" onClick={onClick} />);
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('renders an optional icon and title', () => {
    render(
      <MemoryActionButton label="Details" icon={Sparkles} title="More detail" onClick={() => {}} />,
    );
    const button = screen.getByRole('button', { name: 'Details' });
    expect(button.getAttribute('title')).toBe('More detail');
    expect(button.querySelector('svg')).not.toBeNull();
  });

  it('defaults to the neutral tone without crashing', () => {
    render(<MemoryActionButton label="Quiet" onClick={() => {}} />);
    expect(screen.getByRole('button', { name: 'Quiet' })).toBeInTheDocument();
  });
});
