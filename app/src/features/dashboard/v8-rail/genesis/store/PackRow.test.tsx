import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MADE_BY_MIND_LIGHT_PACKS } from './madeByMindLightPacks';
import { SHARED_PACK_FIXTURES, STORE_BOARD_SELECTED_ID } from './storePackFixtures';
import { PackRow } from './PackRow';

const tutoringPack = SHARED_PACK_FIXTURES.find((p) => p.id === STORE_BOARD_SELECTED_ID)!;

describe('PackRow', () => {
  it('renders Mind Light row with blurb and no nonprofit chips, and calls onSelect', () => {
    const onSelect = vi.fn();
    render(
      <ul>
        <PackRow pack={MADE_BY_MIND_LIGHT_PACKS[0]} selected={false} onSelect={onSelect} />
      </ul>,
    );

    const btn = screen.getByRole('button', { name: /Food Pantry/i });
    expect(btn).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByText('Visits, pounds given out, and shelf stock')).toBeInTheDocument();
    expect(screen.queryByText('Verified')).toBeNull();

    fireEvent.click(btn);
    expect(onSelect).toHaveBeenCalledWith('food-pantry');
  });

  it('renders nonprofit row with author org, verified/reviewed/used-by chips, and aria-pressed', () => {
    render(
      <ul>
        <PackRow pack={tutoringPack} selected onSelect={vi.fn()} />
      </ul>,
    );

    const btn = screen.getByRole('button', { name: /After-school Tutoring/i });
    expect(btn).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('by Northgate Youth Partners')).toBeInTheDocument();
    expect(screen.getByText('Verified')).toBeInTheDocument();
    expect(screen.getByText('Reviewed')).toBeInTheDocument();
    expect(screen.getByText('Used by 22')).toBeInTheDocument();
  });
});
