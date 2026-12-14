import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { WorkspacePageShell } from './WorkspacePageShell';
import type { WorkspacePageShellProps } from './pageTypes';

const savedPages = [
  { id: 'food', title: 'Community Food Access', pinned: true },
  { id: 'youth', title: 'Youth Mentorship', pinned: false },
];

function setup(overrides: Partial<WorkspacePageShellProps> = {}) {
  const onSelectPage = vi.fn();
  const onAddWidget = vi.fn();
  const actions = {
    create: vi.fn().mockResolvedValue({ ok: true }),
    rename: vi.fn().mockResolvedValue({ ok: true }),
    pin: vi.fn().mockResolvedValue({ ok: true }),
    archive: vi.fn().mockResolvedValue({ ok: true }),
  };
  render(
    <WorkspacePageShell
      workspaceLabel="Programs"
      accent="#059669"
      pages={{ status: 'ready', pages: savedPages }}
      selectedPageId="food"
      nextDecision={{
        status: 'ready',
        decision: {
          title: 'Review the funder report',
          detail: 'Two records need a human decision.',
          dueLabel: 'Due Nov 18',
          actionLabel: 'Review requirements',
          onOpen: vi.fn(),
        },
      }}
      onSelectPage={onSelectPage}
      onAddWidget={onAddWidget}
      actions={actions}
      {...overrides}
    >
      <div data-testid="supporting-widgets">Actual widget grid</div>
    </WorkspacePageShell>,
  );
  return { onSelectPage, onAddWidget, actions };
}

describe('WorkspacePageShell', () => {
  it('puts the next decision before supporting widgets and keeps Overview reachable', () => {
    const { onSelectPage } = setup();
    const panel = screen.getByRole('tabpanel');
    expect(panel.firstElementChild).toBe(screen.getByRole('region', { name: 'Next decision' }));
    expect(screen.getByRole('heading', { name: 'Community Food Access' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Review the funder report' })).toBeTruthy();
    expect(screen.getByTestId('supporting-widgets')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Overview' }));
    expect(onSelectPage).toHaveBeenCalledWith(null);
  });

  it('uses arrow keys to select and focus saved page tabs', () => {
    const { onSelectPage } = setup();
    screen.getByRole('tab', { name: 'Community Food Access, pinned' }).focus();
    fireEvent.keyDown(screen.getByRole('tablist', { name: 'Programs pages' }), {
      key: 'ArrowRight',
    });
    expect(onSelectPage).toHaveBeenCalledWith('youth');
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'Youth Mentorship' }));
  });

  it('creates a named page and confirms archive before calling the write', async () => {
    const { actions } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'New page' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Page name' }), {
      target: { value: '  Grant reporting  ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create page' }));
    await waitFor(() => expect(actions.create).toHaveBeenCalledWith('Grant reporting'));

    fireEvent.click(screen.getByRole('button', { name: 'Page options' }));
    fireEvent.click(screen.getByRole('button', { name: 'Archive page' }));
    expect(actions.archive).not.toHaveBeenCalled();
    expect(screen.getByText(/past task runs remain in its record/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm archive' }));
    await waitFor(() => expect(actions.archive).toHaveBeenCalledWith('food'));
  });

  it('keeps failures distinct from an empty page', () => {
    const retry = vi.fn();
    setup({ pages: { status: 'error', retry }, nextDecision: { status: 'empty' } });
    expect(screen.getByRole('alert').textContent).toContain('Could not load workspace pages');
    expect(screen.queryByText('No decision queued')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledOnce();
  });

  it('does not replace an unavailable page with Overview content', () => {
    const { onSelectPage } = setup({ selectedPageId: 'outside-org' });
    expect(screen.getByRole('alert').textContent).toContain('no longer have access');
    expect(screen.queryByTestId('supporting-widgets')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Open Overview' }));
    expect(onSelectPage).toHaveBeenCalledWith(null);
  });
});
