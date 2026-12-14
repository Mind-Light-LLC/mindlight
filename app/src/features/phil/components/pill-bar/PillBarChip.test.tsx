import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { PillBarChip } from './PillBarChip';

describe('PillBarChip', () => {
  it('renders an icon-only neutral control button at rest without a 3D orb or visible Resume text while preserving sr-only Phil status', async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    const onReact = vi.fn();
    render(
      <PillBarChip
        chip={{ kind: 'idle', orbState: 'idle', label: '' }}
        expanded={false}
        reaction={null}
        onOpen={onOpen}
        onReact={onReact}
      />,
    );
    const chip = screen.getByRole('button', { name: 'Open your conversation with Phil' });
    expect(chip).not.toHaveTextContent(/Resume/i);
    expect(chip).toHaveAttribute('data-kind', 'idle');
    expect(chip).toHaveAttribute('aria-expanded', 'false');
    expect(chip).toHaveAttribute('aria-haspopup', 'dialog');
    expect(screen.getByTestId('phil-island-status')).toHaveTextContent('Phil');
    expect(screen.queryByTestId('phil-island-orb')).toBeNull();

    await user.hover(chip);
    expect(onReact).toHaveBeenCalled();
    await user.click(chip);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('renders a flat status chip with a 6px statusDot while Phil works or waits', () => {
    render(
      <PillBarChip
        chip={{ kind: 'attention', orbState: 'attention', label: '1 needs your OK' }}
        expanded
        reaction={null}
        onOpen={vi.fn()}
        onReact={vi.fn()}
      />,
    );
    const chip = screen.getByTestId('phil-island-capsule');
    expect(chip).toHaveAccessibleName('1 needs your OK. Open the conversation with Phil');
    expect(chip).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByTestId('phil-island-orb')).toHaveAttribute('data-orb', 'attention');
  });
});
