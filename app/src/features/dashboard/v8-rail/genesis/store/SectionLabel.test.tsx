import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SectionLabel } from './SectionLabel';

describe('SectionLabel', () => {
  it('renders label, optional count, and bordered attribute', () => {
    const { container, rerender } = render(
      <SectionLabel id="sec-1" label="Made by Mind Light" count="5" />,
    );
    expect(screen.getByText('Made by Mind Light')).toHaveAttribute('id', 'sec-1');
    expect(screen.getByText('5')).toBeInTheDocument();
    expect(container.firstElementChild).not.toHaveAttribute('data-bordered');

    rerender(<SectionLabel label="Shared by nonprofits" bordered />);
    expect(container.firstElementChild).toHaveAttribute('data-bordered', 'true');
  });
});
