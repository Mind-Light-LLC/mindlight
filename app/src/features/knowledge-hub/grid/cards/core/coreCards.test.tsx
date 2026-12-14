import { fireEvent, render, screen } from '@testing-library/react';
import { Sparkles } from 'lucide-react';
import { describe, expect, it, vi } from 'vitest';
import {
  CardFace,
  ExpandedStencilSurface,
  type CardDefinition,
  type CardSlot,
  type CardVisibility,
  type ExpandedStencilContext,
} from '@features/widgets';
import { MemoryPageDataProvider, type MemoryPageData } from '../../memoryPageData';
import {
  BOARD_AND_TEAM_CARD,
  NOT_SET_UP,
  PROFILE_EDIT_TAB,
  PROGRAMS_CARD,
  WHO_WE_ARE_CARD,
  YEARLY_NUMBERS_CARD,
  placeholderCard,
  readState,
} from './coreCards';

const slotAt = (card: CardDefinition, visibility: CardVisibility = 'full'): CardSlot => ({
  card,
  visibility,
  savedSize: card.defaultSize,
  size: card.defaultSize,
  sizeClass: card.defaultSize.colSpan > 1 ? 'wide' : '1x1',
  lifted: false,
  controls: {
    arranging: false,
    busy: null,
    handle: null,
    onNextSize: null,
    onCornerDown: null,
  },
});

function makeData(over: Partial<MemoryPageData> = {}): MemoryPageData {
  return {
    org: {
      state: 'ready',
      value: {
        mission_statement: 'Youth arts in San Pedro.',
        ein: '990202611',
        annual_revenue: 500000,
        fiscal_year: 2025,
        updated_at: '2026-11-10T00:00:00Z',
      },
      retry: vi.fn(),
    },
    programs: {
      state: 'ready',
      value: [
        { name: 'Harbor Stage', status: 'active', updatedAt: '2026-11-02T00:00:00Z' },
        { name: 'Summer Camp', status: 'ended', updatedAt: null },
      ],
      retry: vi.fn(),
    },
    team: {
      state: 'ready',
      value: [
        { full_name: 'Rosa Tran', role: 'board_member' },
        { full_name: 'Kai Ono', role: 'volunteer' },
      ],
      retry: vi.fn(),
    },
    edit: vi.fn(),
    download: { run: vi.fn(), busy: false, error: null },
    now: new Date('2026-11-16T12:00:00Z'),
    ...over,
  };
}

describe('coreCards and shared helpers', () => {
  it('maps loading, failed, empty, and ready states in readState and placeholderCard', () => {
    const retry = vi.fn();
    const empty = { title: 'Empty', message: 'Empty', label: 'Add', onClick: vi.fn() };
    expect(readState({ state: 'loading', value: null, retry }, null, empty)).toEqual({
      status: 'loading',
    });
    expect(readState({ state: 'failed', value: null, retry }, null, empty)).toEqual({
      status: 'error',
      retry,
    });
    expect(readState({ state: 'ready', value: null, retry }, null, empty).status).toBe('empty');
    expect(readState({ state: 'ready', value: {}, retry }, { ok: true }, empty)).toEqual({
      status: 'ready',
    });

    const mod = placeholderCard({ key: 'rules', title: 'Rules', icon: Sparkles, keeps: 'Rules.' });
    expect(mod.useCardState()).toMatchObject({
      status: 'empty',
      title: NOT_SET_UP,
      message: 'Rules.',
      action: { label: 'Open the record' },
    });
    expect(mod.stencil?.kind).toBe('figure');
    render(<CardFace module={mod} slot={slotAt(mod.card)} />);
    expect(screen.getByText('Rules.')).toBeInTheDocument();
  });

  it('renders all four core cards via CardFace, expanded stencils, summary mode, and Edit doors', () => {
    const data = makeData();
    const openWho = vi.fn();
    const mkCtx = (card: CardDefinition): ExpandedStencilContext => ({
      card,
      page: card.page,
      visibility: 'full',
      orgKey: 'np-1',
      collapse: vi.fn(),
      open: vi.fn(),
    });

    const { rerender } = render(
      <MemoryPageDataProvider value={data}>
        <CardFace module={WHO_WE_ARE_CARD} slot={slotAt(WHO_WE_ARE_CARD.card)} open={openWho} />
        <ExpandedStencilSurface
          stencil={WHO_WE_ARE_CARD.expanded!}
          context={mkCtx(WHO_WE_ARE_CARD.card)}
          title={WHO_WE_ARE_CARD.card.title}
          icon={WHO_WE_ARE_CARD.icon}
          page={WHO_WE_ARE_CARD.card.page}
          motion="settled"
        />
        <CardFace module={YEARLY_NUMBERS_CARD} slot={slotAt(YEARLY_NUMBERS_CARD.card)} />
        <ExpandedStencilSurface
          stencil={YEARLY_NUMBERS_CARD.expanded!}
          context={mkCtx(YEARLY_NUMBERS_CARD.card)}
          title={YEARLY_NUMBERS_CARD.card.title}
          icon={YEARLY_NUMBERS_CARD.icon}
          page={YEARLY_NUMBERS_CARD.card.page}
          motion="settled"
        />
        <CardFace module={PROGRAMS_CARD} slot={slotAt(PROGRAMS_CARD.card)} />
        <ExpandedStencilSurface
          stencil={PROGRAMS_CARD.expanded!}
          context={mkCtx(PROGRAMS_CARD.card)}
          title={PROGRAMS_CARD.card.title}
          icon={PROGRAMS_CARD.icon}
          page={PROGRAMS_CARD.card.page}
          motion="settled"
        />
        <CardFace module={BOARD_AND_TEAM_CARD} slot={slotAt(BOARD_AND_TEAM_CARD.card)} />
        <ExpandedStencilSurface
          stencil={BOARD_AND_TEAM_CARD.expanded!}
          context={mkCtx(BOARD_AND_TEAM_CARD.card)}
          title={BOARD_AND_TEAM_CARD.card.title}
          icon={BOARD_AND_TEAM_CARD.icon}
          page={BOARD_AND_TEAM_CARD.card.page}
          motion="settled"
        />
      </MemoryPageDataProvider>,
    );

    expect(WHO_WE_ARE_CARD.stencil?.kind).toBe('checklist');
    expect(YEARLY_NUMBERS_CARD.stencil?.kind).toBe('figure');
    expect(YEARLY_NUMBERS_CARD.card.hasSummaryFace).toBe(true);
    expect(PROGRAMS_CARD.stencil?.kind).toBe('figure');
    expect(BOARD_AND_TEAM_CARD.stencil?.kind).toBe('figure');

    expect(screen.getAllByText('Youth arts in San Pedro.').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Founded').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Missing').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('$500,000').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('running')).toBeInTheDocument();
    expect(screen.getAllByText('Harbor Stage').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('board')).toBeInTheDocument();
    expect(screen.getAllByText('Rosa Tran').length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getAllByRole('button', { name: /Founded/ })[0]);
    expect(openWho).toHaveBeenCalledWith({ item: 'founded' });

    fireEvent.click(screen.getAllByRole('button', { name: 'Edit profile' })[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Edit in Programs' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Edit in Team' })[0]);
    expect(data.edit).toHaveBeenCalledWith(PROFILE_EDIT_TAB);
    expect(data.edit).toHaveBeenCalledWith('programs');
    expect(data.edit).toHaveBeenCalledWith('team');

    rerender(
      <MemoryPageDataProvider value={data}>
        <CardFace module={WHO_WE_ARE_CARD} slot={slotAt(WHO_WE_ARE_CARD.card, 'summary')} />
        <CardFace module={YEARLY_NUMBERS_CARD} slot={slotAt(YEARLY_NUMBERS_CARD.card, 'summary')} />
        <CardFace module={PROGRAMS_CARD} slot={slotAt(PROGRAMS_CARD.card, 'summary')} />
        <CardFace module={BOARD_AND_TEAM_CARD} slot={slotAt(BOARD_AND_TEAM_CARD.card, 'summary')} />
      </MemoryPageDataProvider>,
    );
    expect(screen.queryByText('Youth arts in San Pedro.')).not.toBeInTheDocument();
    expect(screen.queryByText('Harbor Stage')).not.toBeInTheDocument();
    expect(screen.queryByText('Rosa Tran')).not.toBeInTheDocument();
    expect(screen.getByText('$500,000')).toBeInTheDocument();
    expect(screen.getByText('Totals only.')).toBeInTheDocument();
  });
});
