import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ProgramMapStatus } from './ProgramMapStatus';

describe('ProgramMapStatus', () => {
  it('marks a typed location that has no pin, so the card does not imply one', () => {
    render(<ProgramMapStatus location="Watts, CA" onMap={false} />);

    expect(screen.getByText('Watts, CA')).toBeTruthy();
    expect(screen.getByText('not on map')).toBeTruthy();
  });

  it('drops the warning once a geocoded location links to the program', () => {
    render(<ProgramMapStatus location="Watts, CA" onMap />);

    expect(screen.getByText('Watts, CA')).toBeTruthy();
    expect(screen.queryByText('not on map')).toBeNull();
  });

  it('still reports a mapped program that never had location text typed on it', () => {
    render(<ProgramMapStatus location={null} onMap />);

    expect(screen.getByText('On the map')).toBeTruthy();
  });

  it('renders nothing when there is neither text nor a pin', () => {
    const { container } = render(<ProgramMapStatus location="   " onMap={false} />);

    expect(container.textContent).toBe('');
  });
});
