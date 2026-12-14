import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MADE_BY_MIND_LIGHT_PACKS } from './madeByMindLightPacks';
import {
  SHARED_PACK_FIXTURES,
  STORE_BOARD_AVAILABLE_RECORD_SETS,
  STORE_BOARD_EXPECTED_COPY,
  STORE_BOARD_SELECTED_ID,
} from './storePackFixtures';
import { StartFromOnePane } from './StartFromOnePane';

vi.mock('@hooks/useMlScene', () => ({ useMlScene: () => 'morning' }));

const NOW_2026 = new Date('2026-12-01T12:00:00Z');

describe('StartFromOnePane', () => {
  it('renders the full Store board state and handles selection, preview expansion, and onUse', () => {
    const onUse = vi.fn();
    const onPreviewCards = vi.fn();

    render(
      <StartFromOnePane
        mindLight={MADE_BY_MIND_LIGHT_PACKS}
        shared={{ status: 'ready', packs: SHARED_PACK_FIXTURES, truncated: false }}
        availableRecordSets={STORE_BOARD_AVAILABLE_RECORD_SETS}
        restriction={null}
        initialSelectedId={STORE_BOARD_SELECTED_ID}
        onUse={onUse}
        onPreviewCards={onPreviewCards}
        now={NOW_2026}
      />,
    );

    expect(screen.getByText(STORE_BOARD_EXPECTED_COPY.groupMindLight)).toBeInTheDocument();
    expect(screen.getByText(STORE_BOARD_EXPECTED_COPY.groupShared)).toBeInTheDocument();
    expect(screen.getByText(STORE_BOARD_EXPECTED_COPY.sharedBy)).toBeInTheDocument();
    expect(screen.getByText(STORE_BOARD_EXPECTED_COPY.verified)).toBeInTheDocument();
    expect(screen.getByText(STORE_BOARD_EXPECTED_COPY.reviewed)).toBeInTheDocument();
    expect(screen.getByText(STORE_BOARD_EXPECTED_COPY.usedBy)).toBeInTheDocument();
    expect(screen.getByText(STORE_BOARD_EXPECTED_COPY.cardCount)).toBeInTheDocument();
    expect(screen.getByText(STORE_BOARD_EXPECTED_COPY.listCount)).toBeInTheDocument();
    expect(screen.getByText(STORE_BOARD_EXPECTED_COPY.studentsLock)).toBeInTheDocument();
    expect(screen.getByText(STORE_BOARD_EXPECTED_COPY.tutorsLock)).toBeInTheDocument();
    expect(screen.getByText(STORE_BOARD_EXPECTED_COPY.mapping)).toBeInTheDocument();

    // Preview cards toggles expanded 2-column view (Q8) and calls callback
    const previewBtn = screen.getByRole('button', { name: STORE_BOARD_EXPECTED_COPY.previewCards });
    expect(previewBtn).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(previewBtn);
    expect(previewBtn).toHaveAttribute('aria-pressed', 'true');
    expect(onPreviewCards).toHaveBeenCalledTimes(1);
    expect(onPreviewCards.mock.calls[0]?.[0]?.id).toBe(STORE_BOARD_SELECTED_ID);

    // Use this workspace passes selected pack and proposed mapping
    fireEvent.click(screen.getByRole('button', { name: STORE_BOARD_EXPECTED_COPY.useThis }));
    expect(onUse).toHaveBeenCalledTimes(1);
    expect(onUse.mock.calls[0]?.[0]?.id).toBe(STORE_BOARD_SELECTED_ID);
    expect(onUse.mock.calls[0]?.[1]).toEqual([
      { listKey: 'students', target: { kind: 'existing', recordSet: 'people' } },
      { listKey: 'sessions', target: { kind: 'existing', recordSet: 'programs' } },
      { listKey: 'tutors', target: { kind: 'new' } },
    ]);

    // Selecting another pack updates the preview
    fireEvent.click(screen.getByRole('button', { name: /Food Pantry/i }));
    expect(screen.getByRole('region', { name: 'Preview of Food Pantry' })).toBeInTheDocument();
  });

  it('filters by author org and restores list on Clear search', () => {
    render(
      <StartFromOnePane
        mindLight={MADE_BY_MIND_LIGHT_PACKS}
        shared={{ status: 'ready', packs: SHARED_PACK_FIXTURES, truncated: false }}
        availableRecordSets={[]}
        restriction={null}
        onUse={vi.fn()}
        now={NOW_2026}
      />,
    );

    const search = screen.getByRole('searchbox', { name: STORE_BOARD_EXPECTED_COPY.searchLabel });
    fireEvent.change(search, { target: { value: 'northgate' } });
    expect(
      screen.getByRole('region', { name: 'Preview of After-school Tutoring' }),
    ).toBeInTheDocument();

    fireEvent.change(search, { target: { value: 'zzzzz-no-match' } });
    expect(screen.getByText('No workspaces match "zzzzz-no-match".')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(search).toHaveValue('');
    expect(
      screen.getByRole('group', { name: STORE_BOARD_EXPECTED_COPY.groupMindLight }),
    ).toBeInTheDocument();
  });

  it('handles shared loading, error with retry, empty, truncated, restriction, and cannot-build states', () => {
    const retry = vi.fn();
    const { rerender } = render(
      <StartFromOnePane
        mindLight={MADE_BY_MIND_LIGHT_PACKS}
        shared={{ status: 'loading' }}
        availableRecordSets={[]}
        restriction={null}
        onUse={vi.fn()}
      />,
    );
    expect(screen.getByRole('button', { name: /Food Pantry/i })).toBeInTheDocument();
    expect(screen.getByRole('status', { name: 'Loading workspaces' })).toBeInTheDocument();

    rerender(
      <StartFromOnePane
        mindLight={MADE_BY_MIND_LIGHT_PACKS}
        shared={{ status: 'error', retry }}
        availableRecordSets={[]}
        restriction={null}
        onUse={vi.fn()}
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Shared workspaces could not load. Nothing was changed.',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledTimes(1);

    rerender(
      <StartFromOnePane
        mindLight={MADE_BY_MIND_LIGHT_PACKS}
        shared={{ status: 'ready', packs: [], truncated: false }}
        availableRecordSets={[]}
        restriction={null}
        onUse={vi.fn()}
      />,
    );
    expect(
      screen.getByText('Nothing shared yet. Workspaces other nonprofits share will show up here.'),
    ).toBeInTheDocument();

    rerender(
      <StartFromOnePane
        mindLight={MADE_BY_MIND_LIGHT_PACKS}
        shared={{ status: 'ready', packs: SHARED_PACK_FIXTURES, truncated: true }}
        availableRecordSets={[]}
        restriction={null}
        onUse={vi.fn()}
      />,
    );
    expect(screen.getByText('Showing the first 200 shared workspaces.')).toBeInTheDocument();

    rerender(
      <StartFromOnePane
        mindLight={MADE_BY_MIND_LIGHT_PACKS}
        shared={{ status: 'ready', packs: SHARED_PACK_FIXTURES, truncated: false }}
        availableRecordSets={[]}
        restriction={{ reason: 'staff_shared_off' }}
        onUse={vi.fn()}
      />,
    );
    expect(screen.getByText('Shared workspaces are off for staff.')).toBeInTheDocument();
    expect(screen.queryByText('After-school Tutoring')).toBeNull();

    const gatedPack = { ...MADE_BY_MIND_LIGHT_PACKS[0], requires: 'custom lists' };
    rerender(
      <StartFromOnePane
        mindLight={[gatedPack]}
        shared={{ status: 'ready', packs: [], truncated: false }}
        availableRecordSets={[]}
        restriction={null}
        onUse={vi.fn()}
      />,
    );
    expect(screen.getByRole('button', { name: STORE_BOARD_EXPECTED_COPY.useThis })).toBeDisabled();
    expect(
      screen.getByText(
        'Food Pantry needs custom lists, which your organization does not have yet.',
      ),
    ).toBeInTheDocument();
  });
});
