import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { HandCoins } from 'lucide-react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineCard, cardSize as s } from '../../cardSizes';
import { STENCIL_TEXT_BUDGETS, assertZeroBubbleOverflow } from '../stencilLayout';
import { ExpandedStencilSurface } from './ExpandedStencilSurface';
import { STRESS_ORG_NAME, expandedFixtures } from './expandedStencilFixtures';
import {
  EXPANDED_STENCIL_KINDS,
  type ExpandedCardStencil,
  type ExpandedStencilContext,
  type ExpandedStencilHandlers,
  type ExpandedStencilKind,
  type ExpandedStencilModels,
} from './expandedTypes';

const card = defineCard({
  page: 'finances',
  group: 'money-totals',
  key: 'payables',
  title: 'Bills to approve',
  hasSummaryFace: true,
  size: { min: s(1, 1), max: s(4, 2), presets: [s(2, 2)], defaultSize: s(2, 2) },
});

function stencilFor<K extends ExpandedStencilKind>(
  kind: K,
  model: ExpandedStencilModels[K],
): ExpandedCardStencil {
  return { kind, shape: 'ledger', useModel: () => model } as ExpandedCardStencil;
}

function draw(
  kind: ExpandedStencilKind,
  opts: {
    stress?: boolean;
    handlers?: ExpandedStencilHandlers;
    collapse?: () => void;
    readOnlyActor?: string | null;
  } = {},
) {
  const models = expandedFixtures(opts.stress ?? false, opts.handlers);
  const context: ExpandedStencilContext = {
    card,
    page: 'finances',
    visibility: 'full',
    collapse: opts.collapse ?? (() => {}),
    open: () => {},
    readOnlyActor: opts.readOnlyActor,
  };
  return render(
    <ExpandedStencilSurface
      stencil={stencilFor(kind, models[kind])}
      context={context}
      title={card.title}
      icon={HandCoins}
      page="finances"
    />,
  );
}

const BODY_TESTID: Record<ExpandedStencilKind, string> = {
  'graph-explorer': 'expanded-graph-explorer',
  'creator-studio': 'expanded-creator-studio',
  'calendar-matrix': 'expanded-calendar-matrix',
  'kanban-board': 'expanded-kanban-board',
  'media-gallery': 'expanded-media-gallery',
  'dossier-split': 'expanded-dossier-split',
  'action-queue': 'expanded-action-queue',
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('ExpandedStencilSurface', () => {
  it('lists exactly the seven expanded kinds', () => {
    expect(EXPANDED_STENCIL_KINDS).toEqual([
      'graph-explorer',
      'creator-studio',
      'calendar-matrix',
      'kanban-board',
      'media-gallery',
      'dossier-split',
      'action-queue',
    ]);
  });

  it.each(EXPANDED_STENCIL_KINDS)('draws %s in place over the dim veil with its body', (kind) => {
    draw(kind);
    const layer = screen.getByTestId('expanded-stencil-layer');
    expect(layer.querySelector('[aria-hidden="true"]')).not.toBeNull();
    expect(screen.getByTestId(BODY_TESTID[kind])).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Bills to approve' })).toBeInTheDocument();
    expect(layer.querySelector(`[data-expanded-kind="${kind}"]`)).not.toBeNull();
    assertZeroBubbleOverflow(layer);
  });

  it.each(EXPANDED_STENCIL_KINDS)('keeps %s inside its token budgets under stress text', (kind) => {
    draw(kind, { stress: true });
    const layer = screen.getByTestId('expanded-stencil-layer');
    assertZeroBubbleOverflow(layer);
    for (const chip of layer.querySelectorAll('button[aria-pressed] span')) {
      expect((chip.textContent ?? '').length).toBeLessThanOrEqual(STENCIL_TEXT_BUDGETS.chip);
    }
    expect(layer.querySelectorAll('[data-stencil-bubble]').length).toBeGreaterThan(0);
  });

  it('cuts a 72-character row title to its budget and keeps the full text in title', () => {
    draw('action-queue', { stress: true });
    const cut = screen.getByTitle(STRESS_ORG_NAME);
    expect(cut.textContent?.length).toBeLessThanOrEqual(STENCIL_TEXT_BUDGETS.rowTitle);
    expect(cut.textContent?.endsWith('\u2026')).toBe(true);
  });

  it('routes lens chips, rows and items through the typed callbacks', () => {
    const onSelectChip = vi.fn();
    const onSelectItem = vi.fn();
    draw('kanban-board', { handlers: { onSelectChip, onSelectItem } });
    fireEvent.click(screen.getByRole('button', { name: 'Restricted' }));
    expect(onSelectChip).toHaveBeenCalledWith({ groupId: 'lens', chipId: 'restricted' });
    fireEvent.click(screen.getByRole('button', { name: /Wells Fargo Foundation/ }));
    expect(onSelectItem).toHaveBeenCalledWith('k2');
  });

  it('asks before a governed write and calls onAction once with the row id', async () => {
    let finish: () => void = () => {};
    const onAction = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    draw('action-queue', { handlers: { onAction } });
    fireEvent.click(screen.getByRole('button', { name: 'Approve payment' }));
    expect(onAction).not.toHaveBeenCalled();
    const ask = screen.getByRole('group', { name: 'Send $4,200 to Sunrise Pantry?' });
    fireEvent.click(within(ask).getByRole('button', { name: 'Approve' }));
    expect(onAction).toHaveBeenCalledWith({ actionId: 'approve', itemId: 'r1' });
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Approve payment' })).toHaveAttribute('aria-busy'),
    );
    await act(async () => finish());
    expect(screen.getByRole('button', { name: 'Approve payment' })).not.toHaveAttribute(
      'aria-busy',
    );
    expect(onAction).toHaveBeenCalledTimes(1);
  });

  it('draws no writes for a view-only viewer and says who can act', () => {
    const onAction = vi.fn();
    draw('action-queue', { handlers: { onAction }, readOnlyActor: 'Finance' });
    expect(screen.getByTestId('expanded-readonly-note')).toHaveTextContent(
      'Audit read-only view. Finance can act on this card.',
    );
    expect(screen.queryByRole('button', { name: 'Approve payment' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Hold' })).toBeNull();
    expect(screen.getByText('Approved')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Collapse Bills to approve' })).toBeEnabled();
  });

  it('shows the whole approval question, with amount and recipient, before a write', () => {
    draw('action-queue', { stress: true, handlers: { onAction: vi.fn() } });
    fireEvent.click(screen.getByRole('button', { name: 'Approve payment' }));
    const prompt = `Send $12,450,000 to ${STRESS_ORG_NAME}?`;
    expect(prompt.length).toBeGreaterThan(STENCIL_TEXT_BUDGETS.rowTitle);
    expect(screen.getByRole('group', { name: prompt })).toHaveTextContent(prompt);
  });

  it('cancels a confirm without writing and says when a write fails', async () => {
    const onAction = vi.fn(() => Promise.reject(new Error('denied')));
    draw('creator-studio', { handlers: { onAction } });
    fireEvent.click(screen.getByRole('button', { name: 'Send to donors' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onAction).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Send to donors' }));
    fireEvent.click(screen.getByRole('button', { name: 'Send now' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not finish. Try again.');
  });

  it('collapses from its button and from Escape', () => {
    const collapse = vi.fn();
    draw('graph-explorer', { collapse });
    fireEvent.click(screen.getByRole('button', { name: 'Collapse Bills to approve' }));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(collapse).toHaveBeenCalledTimes(2);
  });

  it('draws loading, error and empty states in place of the body', () => {
    const base = expandedFixtures(false)['action-queue'];
    const context: ExpandedStencilContext = {
      card,
      page: 'finances',
      visibility: 'full',
      collapse: () => {},
      open: () => {},
    };
    const drawModel = (model: ExpandedStencilModels['action-queue']) =>
      render(
        <ExpandedStencilSurface
          stencil={stencilFor('action-queue', model)}
          context={context}
          title="Queue"
          icon={HandCoins}
          page="finances"
          placement="embedded"
        />,
      );
    const loading = drawModel({ ...base, loading: true });
    expect(screen.getByLabelText('Loading')).toHaveAttribute('aria-busy', 'true');
    loading.unmount();
    const failed = drawModel({ ...base, error: 'The ledger could not be read.' });
    expect(screen.getByRole('alert')).toHaveTextContent('The ledger could not be read.');
    failed.unmount();
    drawModel({ ...base, rows: [], zeroLine: 'Nothing is waiting on you.' });
    expect(screen.getByText('Nothing is waiting on you.')).toBeInTheDocument();
    expect(screen.queryByTestId('expanded-stencil-layer')).toBeNull();
  });

  it('settles motion when asked, and when the system prefers reduced motion', () => {
    const first = draw('graph-explorer');
    expect(first.container.querySelector('[data-expanded-kind]')?.getAttribute('data-motion')).toBe(
      'auto',
    );
    first.unmount();
    vi.stubGlobal(
      'matchMedia',
      (query: string) =>
        ({
          matches: query.includes('prefers-reduced-motion'),
          media: query,
          addEventListener: () => {},
          removeEventListener: () => {},
        }) as unknown as MediaQueryList,
    );
    const reduced = draw('graph-explorer');
    expect(
      reduced.container.querySelector('[data-expanded-kind]')?.getAttribute('data-motion'),
    ).toBe('settled');
  });
});
