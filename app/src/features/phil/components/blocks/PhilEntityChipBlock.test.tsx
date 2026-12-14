import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PhilEntityChipBlock } from './PhilEntityChipBlock';
import type { PhilBlock } from '@/types/philEnvelope';

function chipBlock(fields: Record<string, unknown>): PhilBlock {
  return { kind: 'entity_chip', ...fields } as unknown as PhilBlock;
}

describe('PhilEntityChipBlock', () => {
  it('renders "label · count" with an accessible label', () => {
    render(
      <PhilEntityChipBlock
        block={chipBlock({ label: 'Prospects', count: 3, entity: 'prospect' })}
      />,
    );
    const chip = screen.getByTestId('phil-block-entity-chip');
    expect(chip).toHaveAttribute('aria-label', 'Prospects, 3');
    expect(screen.getByText('Prospects')).toBeInTheDocument();
    expect(screen.getByTestId('phil-block-entity-chip-count')).toHaveTextContent('3');
  });

  it('renders the label alone when count is undefined', () => {
    render(<PhilEntityChipBlock block={chipBlock({ label: 'Prospects' })} />);
    expect(screen.getByText('Prospects')).toBeInTheDocument();
    expect(screen.queryByTestId('phil-block-entity-chip-count')).toBeNull();
    expect(screen.getByTestId('phil-block-entity-chip')).toHaveAttribute('aria-label', 'Prospects');
  });

  it('renders "label · 0" for a zero count (never blank, never NaN)', () => {
    render(<PhilEntityChipBlock block={chipBlock({ label: 'Grants', count: 0 })} />);
    const count = screen.getByTestId('phil-block-entity-chip-count');
    expect(count).toHaveTextContent('0');
    expect(screen.getByTestId('phil-block-entity-chip')).toHaveAttribute('aria-label', 'Grants, 0');
  });

  it('falls back to a default label and renders nothing weird on a minimal block', () => {
    render(<PhilEntityChipBlock block={chipBlock({})} />);
    expect(screen.getByTestId('phil-block-entity-chip')).toBeInTheDocument();
    expect(screen.getByText('Items')).toBeInTheDocument();
  });
});
