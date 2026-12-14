import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MADE_BY_MIND_LIGHT_PACKS } from './madeByMindLightPacks';
import {
  SHARED_PACK_FIXTURES,
  STORE_BOARD_AVAILABLE_RECORD_SETS,
  STORE_BOARD_EXPECTED_COPY,
  STORE_BOARD_SELECTED_ID,
} from './storePackFixtures';
import { PackPreview } from './PackPreview';
import { proposeListMapping } from './storeMapping';

vi.mock('@hooks/useMlScene', () => ({ useMlScene: () => 'morning' }));

const tutoringPack = SHARED_PACK_FIXTURES.find((p) => p.id === STORE_BOARD_SELECTED_ID)!;
const foodPantryPack = MADE_BY_MIND_LIGHT_PACKS[0];

describe('PackPreview', () => {
  it('renders nonprofit preview with structure-only banner, pills, lock pills, and mapping chips', () => {
    const mapping = proposeListMapping(tutoringPack, STORE_BOARD_AVAILABLE_RECORD_SETS);
    render(
      <PackPreview pack={tutoringPack} mapping={mapping} now={new Date('2026-12-01T12:00:00Z')} />,
    );

    expect(
      screen.getByRole('region', { name: 'Preview of After-school Tutoring' }),
    ).toBeInTheDocument();
    expect(screen.getByText(STORE_BOARD_EXPECTED_COPY.sharedBy)).toBeInTheDocument();
    expect(screen.getByText(STORE_BOARD_EXPECTED_COPY.verified)).toBeInTheDocument();
    expect(screen.getByText(STORE_BOARD_EXPECTED_COPY.reviewed)).toBeInTheDocument();
    expect(screen.getByText('Your People')).toBeInTheDocument();
    expect(screen.getByText('Your Programs')).toBeInTheDocument();
    expect(screen.getByText('New list')).toBeInTheDocument();
    expect(screen.getByRole('note')).toHaveTextContent(
      'Structure only. No students, names, notes, or numbers from Northgate Youth Partners are shared.',
    );
  });

  it('renders Mind Light pack without nonprofit pills and supports expanded card view', () => {
    const mapping = proposeListMapping(foodPantryPack, []);
    const { container } = render(
      <PackPreview pack={foodPantryPack} mapping={mapping} previewExpanded />,
    );

    expect(screen.getByRole('region', { name: 'Preview of Food Pantry' })).toHaveAttribute(
      'data-preview-expanded',
      'true',
    );
    expect(screen.getByText('Made by Mind Light')).toBeInTheDocument();
    expect(screen.queryByText(STORE_BOARD_EXPECTED_COPY.verified)).toBeNull();
    expect(screen.getByRole('note')).toHaveTextContent(
      'Structure only. Nothing from any nonprofit is included.',
    );
    expect(container.querySelectorAll('[data-variant="card"]').length).toBe(
      foodPantryPack.cards.length,
    );
  });
});
