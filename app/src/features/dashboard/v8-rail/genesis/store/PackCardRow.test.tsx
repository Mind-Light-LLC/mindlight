import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  SHARED_PACK_FIXTURES,
  STORE_BOARD_EXPECTED_COPY,
  STORE_BOARD_SELECTED_ID,
} from './storePackFixtures';
import { PackCardRow } from './PackCardRow';

const tutoringPack = SHARED_PACK_FIXTURES.find((p) => p.id === STORE_BOARD_SELECTED_ID)!;

describe('PackCardRow', () => {
  it('renders shape with resolved list title and ASCII size chip in thumb and expanded modes', () => {
    const listTitleByKey = new Map<string, string>([['students', 'Students']]);
    const { container, rerender } = render(
      <ul>
        <PackCardRow
          card={tutoringPack.cards[0]}
          colorId={tutoringPack.colorId}
          listTitleByKey={listTitleByKey}
        />
      </ul>,
    );

    expect(screen.getByText('Students waiting for a tutor')).toBeInTheDocument();
    expect(screen.getByText(STORE_BOARD_EXPECTED_COPY.firstCardShape)).toBeInTheDocument();
    expect(screen.getByText(STORE_BOARD_EXPECTED_COPY.firstCardSize)).toBeInTheDocument();
    expect(container.querySelector('[data-variant="thumb"]')).not.toBeNull();

    rerender(
      <ul>
        <PackCardRow
          card={tutoringPack.cards[0]}
          colorId={tutoringPack.colorId}
          listTitleByKey={listTitleByKey}
          expanded
        />
      </ul>,
    );
    expect(container.querySelector('[data-variant="card"]')).not.toBeNull();
  });
});
