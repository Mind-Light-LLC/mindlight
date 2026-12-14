import React from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { EntityCreatedCard } from './EntityCreatedCard';
import { resolveBlockComponent } from './blocks/blockRegistry';
import { PhilBlockRenderer } from './blocks/PhilBlockRenderer';

const program = {
  type: 'program' as const,
  id: 'p-1',
  title: 'Weekend Backpack Meals',
  status: 'draft',
};

describe('EntityCreatedCard', () => {
  it('reads as an approved action card with the status receipt', () => {
    render(<EntityCreatedCard data={program} />);
    expect(screen.getByTestId('phil-entity-created-card-eyebrow')).toHaveTextContent(
      'Program created',
    );
    expect(screen.getByText('Weekend Backpack Meals')).toBeInTheDocument();
    expect(screen.getByText('Created as draft')).toBeInTheDocument();
  });

  it('names the goal on a campaign', () => {
    render(
      <EntityCreatedCard
        data={{ type: 'campaign', id: 'c-1', title: 'Spring appeal', status: 'active', goal: 5000 }}
      />,
    );
    expect(screen.getByText('Created as active · Goal: $5,000')).toBeInTheDocument();
  });

  it('renders through the core block registry as an entity_created block', () => {
    const block = { kind: 'entity_created' as const, data: program };
    expect(resolveBlockComponent(block).name).toBe('PhilEntityCreatedBlock');
    render(<PhilBlockRenderer blocks={[block]} />);
    expect(screen.getByTestId('phil-entity-created-card')).toBeInTheDocument();
    expect(screen.queryByTestId('phil-block-unknown')).toBeNull();
  });
});
