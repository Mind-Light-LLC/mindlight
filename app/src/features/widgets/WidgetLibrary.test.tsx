import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { WidgetLibrary } from './WidgetLibrary';

const catalog = [
  {
    id: 'own-task',
    name: 'Check report readiness',
    summary: 'Find missing report evidence.',
    kind: 'task' as const,
    source: 'team' as const,
    installable: true,
    reviewStatus: 'draft',
  },
  {
    id: 'shared-tool',
    name: 'Evidence tracker',
    summary: 'Track the counts a funder needs.',
    kind: 'tool' as const,
    source: 'shared' as const,
    installable: true,
    reviewStatus: 'listed',
  },
  {
    id: 'incomplete-kit',
    name: 'Report kit',
    summary: 'A setup missing its descriptor.',
    kind: 'kit' as const,
    source: 'team' as const,
    installable: false,
    reviewStatus: 'draft',
  },
];

const renderLibrary = (overrides: Record<string, unknown> = {}) => {
  const onAdd = vi.fn();
  const onClose = vi.fn();
  render(
    <WidgetLibrary
      workspaceLabel="Programs"
      state={{ status: 'ready', templates: catalog, truncated: false }}
      installedTemplateIds={new Set(['own-task'])}
      addingId={null}
      onAdd={onAdd}
      onClose={onClose}
      {...overrides}
    />,
  );
  return { onAdd, onClose };
};

describe('WidgetLibrary', () => {
  it('shows team setups first, a reviewed shared section, and an honest cost description', () => {
    renderLibrary();
    expect(screen.getByRole('dialog', { name: 'Add a widget' })).toBeTruthy();
    expect(screen.getByText('Check report readiness')).toBeTruthy();
    expect(screen.getByText('Task · uses allowance when delivered')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Shared' }));
    expect(screen.getByText('Evidence tracker')).toBeTruthy();
    expect(screen.getByText('Tool · free')).toBeTruthy();
    expect(screen.queryByText('Check report readiness')).toBeNull();
  });

  it('prevents a duplicate or incomplete install and adds a usable setup', () => {
    const { onAdd } = renderLibrary();
    expect(
      (
        screen.getByRole('button', {
          name: 'Already on page: Check report readiness',
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    expect(
      (screen.getByRole('button', { name: 'Setup incomplete: Report kit' }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Shared' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add Evidence tracker' }));
    expect(onAdd).toHaveBeenCalledWith('shared-tool');
  });

  it('filters by kind and search without inventing a result', () => {
    renderLibrary();
    fireEvent.click(screen.getByRole('button', { name: 'Kits' }));
    expect(screen.getByText('Report kit')).toBeTruthy();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search widgets' }), {
      target: { value: 'absent' },
    });
    expect(screen.getByText('No matching widgets')).toBeTruthy();
  });

  it('distinguishes loading and failed reads, with a retry action', () => {
    const retry = vi.fn();
    renderLibrary({ state: { status: 'loading' } });
    expect(screen.getByText('Loading widget library')).toBeTruthy();
    renderLibrary({ state: { status: 'error', retry } });
    expect(screen.getByText('Could not load widget library')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledOnce();
  });
});
