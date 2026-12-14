import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { RoleUseCasesBentoGrid } from './RoleUseCasesBentoGrid';
import { ROLE_USE_CASES_BENTO } from './roleUseCasesBentoData';

describe('RoleUseCasesBentoGrid', () => {
  it('renders role-specific cards and over-time flows for donors & volunteers', () => {
    const config = ROLE_USE_CASES_BENTO.donors_volunteers;
    render(
      <RoleUseCasesBentoGrid
        activeRole="donors_volunteers"
        layoutVariant={config.layoutVariant}
        cards={config.cards}
      />,
    );

    expect(screen.getByTestId('role-bento-grid-donors_volunteers')).toBeInTheDocument();
    for (const card of config.cards) {
      expect(screen.getByText(card.title)).toBeInTheDocument();
      expect(screen.getByText(card.badge)).toBeInTheDocument();
      for (const item of card.timeline) {
        expect(screen.getByText(item.when)).toBeInTheDocument();
        expect(screen.getByText(item.step)).toBeInTheDocument();
      }
    }
  });

  it('renders distinct bento layouts for foundations and other non-staff roles', () => {
    const foundations = ROLE_USE_CASES_BENTO.foundations;
    const { rerender } = render(
      <RoleUseCasesBentoGrid
        activeRole="foundations"
        layoutVariant={foundations.layoutVariant}
        cards={foundations.cards}
      />,
    );

    expect(screen.getByTestId('role-bento-grid-foundations')).toBeInTheDocument();
    expect(screen.getByText(foundations.cards[0].title)).toBeInTheDocument();

    const board = ROLE_USE_CASES_BENTO.board;
    rerender(
      <RoleUseCasesBentoGrid
        activeRole="board"
        layoutVariant={board.layoutVariant}
        cards={board.cards}
      />,
    );
    expect(screen.getByTestId('role-bento-grid-board')).toBeInTheDocument();
    expect(screen.getByText(board.cards[0].title)).toBeInTheDocument();
  });
});
