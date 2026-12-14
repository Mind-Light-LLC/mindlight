import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import RelationshipQuestion from './RelationshipQuestion';
import { RELATIONSHIP_CHOICES } from './relationshipChoices';

describe('RelationshipQuestion', () => {
  it('offers every relationship choice cleanly', () => {
    render(<RelationshipQuestion onChoose={vi.fn()} />);

    expect(screen.getByRole('region', { name: 'Choose your role' })).toBeInTheDocument();
    for (const choice of RELATIONSHIP_CHOICES) {
      expect(screen.getByTestId(`relationship-${choice.key}`)).toHaveTextContent(choice.title);
    }
  });

  it('hands back the chosen relationship', () => {
    const onChoose = vi.fn();
    render(<RelationshipQuestion onChoose={onChoose} />);

    fireEvent.click(screen.getByTestId('relationship-volunteer'));

    expect(onChoose).toHaveBeenCalledWith(
      expect.objectContaining({ key: 'volunteer', door: 'donor', participation: 'volunteer' }),
    );
  });

  it('separates individuals from organizations', () => {
    render(<RelationshipQuestion onChoose={vi.fn()} />);

    expect(screen.getByRole('heading', { level: 2, name: 'As an individual' })).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 2, name: 'For an organization' }),
    ).toBeInTheDocument();
  });
});
