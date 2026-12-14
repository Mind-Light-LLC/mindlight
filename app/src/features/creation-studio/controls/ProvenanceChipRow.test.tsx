import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { ProvenanceChipRow } from './ProvenanceChipRow';
import { PROVENANCE_DRIVERS, PROVENANCE_DRIVER_LABELS } from '../types';
import type { ProvenanceDriver } from '../types';

function Harness() {
  const [value, setValue] = React.useState<ProvenanceDriver[]>([]);
  return (
    <>
      <ProvenanceChipRow value={value} onChange={setValue} />
      <output data-testid="value">{value.join(',')}</output>
    </>
  );
}

describe('ProvenanceChipRow', () => {
  it('renders all five drivers', () => {
    render(<Harness />);
    PROVENANCE_DRIVERS.forEach((driver) => {
      expect(
        screen.getByRole('button', { name: PROVENANCE_DRIVER_LABELS[driver] }),
      ).toBeInTheDocument();
    });
  });

  it('multi-selects and de-selects drivers', () => {
    render(<Harness />);
    const funding = screen.getByRole('button', { name: 'New funding' });
    const seasonal = screen.getByRole('button', { name: 'Seasonal' });
    fireEvent.click(funding);
    fireEvent.click(seasonal);
    expect(funding).toHaveAttribute('aria-pressed', 'true');
    expect(seasonal).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('value')).toHaveTextContent('new_funding,seasonal');
    fireEvent.click(funding);
    expect(funding).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByTestId('value')).toHaveTextContent('seasonal');
  });

  it('starts with an empty (valid) selection', () => {
    render(<Harness />);
    expect(screen.getByTestId('value')).toHaveTextContent('');
    PROVENANCE_DRIVERS.forEach((driver) => {
      expect(
        screen.getByRole('button', { name: PROVENANCE_DRIVER_LABELS[driver] }),
      ).toHaveAttribute('aria-pressed', 'false');
    });
  });
});
