import { fireEvent, render, screen } from '@testing-library/react';
import { Phone } from 'lucide-react';
import { describe, expect, it, vi } from 'vitest';
import { V8Avatars, V8RowAction, V8Source, renderV8Cell } from './v8ListParts';
import type { V8Cell } from './viewFaceModel';

describe('v8ListParts', () => {
  it('renders V8Source with source copy', () => {
    render(<V8Source>From your Landlords list, 214 rows</V8Source>);
    expect(screen.getByText('From your Landlords list, 214 rows')).toBeInTheDocument();
  });

  it('renders V8RowAction with aria-label, optional icon, and click handler', () => {
    const onClick = vi.fn();
    render(
      <V8RowAction
        label="Call"
        ariaLabel="Call Oak Ridge Properties"
        icon={<Phone size={12} />}
        onClick={onClick}
      />,
    );
    const btn = screen.getByRole('button', { name: 'Call Oak Ridge Properties' });
    expect(btn).toHaveTextContent('Call');
    fireEvent.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('renders V8Avatars with initials, img role, and deterministic tones', () => {
    const { container } = render(
      <V8Avatars
        names={['Maya Lin', 'Devon Brooks']}
        label="Approved by Maya Lin and Devon Brooks"
      />,
    );
    const group = screen.getByRole('img', { name: 'Approved by Maya Lin and Devon Brooks' });
    expect(group).toHaveTextContent('ML');
    expect(group).toHaveTextContent('DB');

    const { container: second } = render(
      <V8Avatars names={['Maya Lin']} label="Approved by Maya Lin" />,
    );
    const firstClass = container.querySelector('[role="img"] > span')?.className;
    const secondClass = second.querySelector('[role="img"] > span')?.className;
    expect(firstClass).toBe(secondClass);
  });

  it('renders all V8Cell variants via renderV8Cell and forwards action callbacks', () => {
    const onAction = vi.fn();
    const cells: readonly V8Cell[] = [
      'Plain text',
      { kind: 'warn', text: '41 days' },
      { kind: 'pill', label: 'Valued', tone: 'ok' },
      { kind: 'lock', label: 'Locked' },
      {
        kind: 'action',
        label: 'Call',
        actionId: 'call-landlord',
        ariaLabel: 'Call landlord row 1',
        icon: 'phone',
      },
      { kind: 'avatars', names: ['Ana Ortiz', 'Ben Cho'], label: 'Approved by Ana and Ben' },
    ];

    render(
      <div>
        {cells.map((cell, idx) => (
          <div key={idx}>{renderV8Cell(cell, onAction, 'row-1')}</div>
        ))}
      </div>,
    );

    expect(screen.getByText('Plain text')).toBeInTheDocument();
    expect(screen.getByText('41 days')).toBeInTheDocument();
    expect(screen.getByText('Valued')).toBeInTheDocument();
    expect(screen.getByText('Locked')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Approved by Ana and Ben' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Call landlord row 1' }));
    expect(onAction).toHaveBeenCalledWith('call-landlord', 'row-1');
  });
});
