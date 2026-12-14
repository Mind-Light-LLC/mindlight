import { render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const listForTab = vi.hoisted(() => vi.fn());
const latestForInstalls = vi.hoisted(() => vi.fn());
const monthlyCountedUnits = vi.hoisted(() => vi.fn());
const dispatchNav = vi.hoisted(() => vi.fn());

vi.mock('@api', () => ({
  widgetLayoutApi: { listForTab },
  taskRunsApi: { latestForInstalls, monthlyCountedUnits },
}));
vi.mock('@features/phil', () => ({
  accentForTab: () => '#22c55e',
  navTargetForCitation: (c: { kind?: string }) =>
    c.kind === 'grant_allocation'
      ? 'financials:funds'
      : c.kind === 'past_answer'
        ? 'grants:library'
        : null,
}));
vi.mock('@features/program-surfaces', () => ({
  resolveProgramSurfaceModule: () => () => <div data-testid="surface-part" />,
}));
vi.mock('@components/ui/Toast', () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn() }),
}));
vi.mock('@lib/dashboardNavigation', () => ({ dispatchDashboardTabNavigation: dispatchNav }));

import { WidgetLevelActionsContext } from './TaskWidgetCard';
import { WidgetGrid } from './WidgetGrid';
import { citationLinks } from './widgetCitations';
import type { WidgetView } from './widgetTypes';

const NOW = new Date(2026, 9, 9, 9, 0);

const task = (overrides: Partial<Extract<WidgetView, { kind: 'task' }>> = {}): WidgetView => ({
  kind: 'task',
  installId: 'i-1',
  title: 'Flag restricted funds near their date',
  source: { kind: 'your_team' },
  level: 'suggest',
  units: 1,
  schedule: '0 6 * * 1',
  trigger: null,
  latestRun: null,
  ...overrides,
});

const renderGrid = (widgets: WidgetView[], extra: Partial<Parameters<typeof WidgetGrid>[0]> = {}) =>
  render(
    <WidgetGrid
      workspaceLabel="Finances"
      accent="#22c55e"
      nonprofitId="org-1"
      state={{ status: 'ready', widgets }}
      allowance={{ usedUnits: 2, includedUnits: null, planName: null }}
      now={NOW}
      {...extra}
    />,
  );

describe('WidgetGrid', () => {
  it('captions the section and states the allowance', () => {
    renderGrid([task()]);
    expect(screen.getByRole('heading', { name: 'Your widgets' })).toBeTruthy();
    expect(screen.getByText('2 tasks used this month · tools are free')).toBeTruthy();
  });

  it('says plainly when Phil has not run a task, and keeps Run now a real button', () => {
    renderGrid([task()]);
    expect(screen.getAllByText('Phil has not run this yet').length).toBeGreaterThan(0);
    const run = screen.getByRole('button', { name: 'Run now' }) as HTMLButtonElement;
    expect(run.disabled).toBe(true);
    expect(screen.getByText('Run now opens when the task runner ships.')).toBeTruthy();
  });

  it('runs a task when the runner is wired, and links each citation', () => {
    const onRunNow = vi.fn();
    renderGrid(
      [
        task({
          latestRun: {
            status: 'delivered',
            finishedAt: new Date(2026, 9, 9, 6, 0).toISOString(),
            createdAt: new Date(2026, 9, 9, 6, 0).toISOString(),
            summary: '2 funds, $18,400, must be spent by Nov 30.',
            citations: [{ key: 'Funds', label: 'Funds', navTarget: 'financials' }],
          },
        }),
      ],
      { onRunNow },
    );
    expect(screen.getByText('2 funds, $18,400, must be spent by Nov 30.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Run now' }));
    expect(onRunNow).toHaveBeenCalledWith('i-1');
    fireEvent.click(screen.getByRole('button', { name: 'Funds' }));
    expect(dispatchNav).toHaveBeenCalledWith('financials', 'Open Funds');
  });

  it('draws tools through the surface registry and kits as named chips', () => {
    renderGrid([
      {
        kind: 'tool',
        installId: 't-1',
        title: 'Case board',
        source: { kind: 'mind_light' },
        part: 'staged_records',
        config: { programId: 'p-1' },
        programId: 'p-1',
      },
      {
        kind: 'kit',
        installId: 'k-1',
        title: 'Month-end close kit',
        source: { kind: 'your_team' },
        children: [
          { key: 'a', title: 'Close checklist', kind: 'tool' },
          { key: 'b', title: 'Bank reconciliation', kind: 'task' },
        ],
      },
    ]);
    expect(screen.getByTestId('surface-part')).toBeTruthy();
    expect(screen.getByText('Close checklist · tool')).toBeTruthy();
    expect(screen.getByText('Bank reconciliation · task')).toBeTruthy();
  });

  it('shows an honest empty grid and an error with retry, never placeholder cards', () => {
    renderGrid([]);
    expect(screen.getByText('No widgets on Finances yet')).toBeTruthy();
    renderGrid([], { state: { status: 'error', retry: vi.fn() } });
    expect(screen.getByText('Could not load your widgets')).toBeTruthy();
  });

  it('renders a three-way radiogroup labelled "How much Phil does" and calls onSetLevel', () => {
    const onSetLevel = vi.fn();
    render(
      <WidgetLevelActionsContext.Provider value={{ onSetLevel }}>
        <WidgetGrid
          workspaceLabel="Finances"
          accent="#10b981"
          nonprofitId="np-1"
          state={{ status: 'ready', widgets: [task({ level: 'suggest' })] }}
          allowance={{ usedUnits: 2, includedUnits: null, planName: null }}
          now={NOW}
        />
      </WidgetLevelActionsContext.Provider>,
    );
    const group = screen.getByRole('radiogroup', { name: 'How much Phil does' });
    expect(group).toBeTruthy();

    const suggestRadio = screen.getByRole('radio', { name: 'Suggest' });
    const approveRadio = screen.getByRole('radio', { name: 'Approve' });
    const autoRadio = screen.getByRole('radio', { name: 'Auto' });

    expect(suggestRadio.getAttribute('aria-checked')).toBe('true');
    expect(approveRadio.getAttribute('aria-checked')).toBe('false');
    expect(autoRadio.getAttribute('aria-checked')).toBe('false');

    fireEvent.click(approveRadio);
    expect(onSetLevel).toHaveBeenCalledWith('i-1', 'approve');
  });

  it('resolves citation deep-links through navTargetForCitation from @features/phil', () => {
    const links = citationLinks([
      { kind: 'grant_allocation', id: 'f-1' },
      { kind: 'past_answer', id: 'pa-1' },
      { kind: 'ledger', id: 'l-1' },
    ]);
    expect(links).toEqual([
      { key: 'Funds', label: 'Funds', navTarget: 'financials:funds' },
      { key: 'Answer library', label: 'Answer library', navTarget: 'grants:library' },
      { key: 'Your mission', label: 'Your mission', navTarget: null },
    ]);
  });
});
