import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DASHBOARD_NAV_EVENT } from '@lib/dashboardNavigation';
import type { TaskDescriptorV1 } from '@lib/widgetDescriptorV1';
import type { InstalledTaskCard } from './customTaskCompose';
import { V8TaskCard } from './V8TaskCard';

const DESC: TaskDescriptorV1 = {
  version: 1,
  kind: 'task',
  title: 'Grant monitor',
  tab: 'grants',
  trigger: { schedule: '0 9 * * 1' },
  defaultLevel: 'suggest',
  units: 4,
  summary: 'Lists deadlines.',
  reads: ['grants.deadlines'],
  actions: ['draft_grant_reminder'],
  forbids: ['send_email'],
};
const RUN = {
  id: 'r1',
  installId: 'i1',
  status: 'delivered' as const,
  resultSummary: 'Found 2 grants.',
  resultCitations: [{ kind: 'grant', id: 'g1' }],
  unitsSpent: 1,
  createdAt: '2026-11-16T08:00:00Z',
  finishedAt: '2026-11-16T08:01:00Z',
  errorMessage: null,
};
const TASK: InstalledTaskCard = {
  installId: 'i1',
  cardKey: 'task.11111111-1111-4111-8111-111111111111',
  templateId: 't1',
  tab: 'grants',
  pageId: null,
  title: DESC.title,
  summary: DESC.summary,
  level: 'suggest',
  units: 4,
  schedule: '0 9 * * 1',
  descriptor: DESC,
  latestRun: RUN,
};

describe('V8TaskCard', () => {
  it('renders draft mode with standing hairline, cadence pill, and no retired task-credit chips', () => {
    const onTestOutput = vi.fn(),
      onConfirmSave = vi.fn(),
      onDiscardDraft = vi.fn();
    render(
      <V8TaskCard
        mode="draft"
        descriptor={DESC}
        explanation="Phil checks weekly."
        testOutput={{ ok: true, message: 'Output check passed: 3 records.' }}
        onTestOutput={onTestOutput}
        onConfirmSave={onConfirmSave}
        onDiscardDraft={onDiscardDraft}
      />,
    );
    const root = screen.getByTestId('v8-task-card-draft');
    expect(root.getAttribute('data-card-kind')).toBe('standing-task');
    expect(root.textContent).toContain('Phil checks weekly.');
    expect(root.textContent).not.toContain('Large task');
    expect(root.textContent).not.toContain('1 task credit');
    expect(screen.getByTestId('v8-task-cadence-pill').textContent).toContain('Runs every Monday');
    expect(screen.getByTestId('v8-task-test-output').getAttribute('role')).toBe('status');
    fireEvent.click(screen.getByRole('button', { name: 'Test output' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save card' }));
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
    expect(onTestOutput).toHaveBeenCalledTimes(1);
    expect(onConfirmSave).toHaveBeenCalledTimes(1);
    expect(onDiscardDraft).toHaveBeenCalledTimes(1);
  });

  it('renders full Suggest | Approve | Auto authority control, humanized details, citations, and summary redaction', () => {
    const onRunNow = vi.fn(),
      onSetLevel = vi.fn(),
      onRemove = vi.fn();
    const nav: unknown[] = [];
    const onNav = (e: Event) => nav.push((e as CustomEvent).detail);
    window.addEventListener(DASHBOARD_NAV_EVENT, onNav);
    const { rerender } = render(
      <V8TaskCard
        mode="installed"
        task={TASK}
        onRunNow={onRunNow}
        onSetLevel={onSetLevel}
        onRemove={onRemove}
      />,
    );
    const card = screen.getByTestId('v8-task-card');
    expect(card.getAttribute('data-card-kind')).toBe('standing-task');
    expect(card.textContent).not.toContain('Large task');
    expect(card.textContent).not.toContain('1 task credit');

    expect(screen.getByRole('group', { name: 'How much Phil does' }).tagName.toLowerCase()).toBe(
      'fieldset',
    );
    expect(screen.getByRole('button', { name: 'Suggest' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
    expect(onSetLevel).toHaveBeenCalledWith('approve');
    fireEvent.click(screen.getByRole('button', { name: 'Auto' }));
    expect(onSetLevel).toHaveBeenCalledWith('auto');

    fireEvent.click(screen.getByRole('button', { name: 'Grants' }));
    expect(nav).toHaveLength(1);
    window.removeEventListener(DASHBOARD_NAV_EVENT, onNav);

    const details = screen.getByRole('button', { name: /Details/i });
    fireEvent.click(details);
    expect(details.getAttribute('aria-expanded')).toBe('true');
    const detailsText = screen.getByTestId('v8-task-details').textContent ?? '';
    expect(detailsText).toContain('Never sends email');
    expect(detailsText).toContain('Grants deadlines');
    expect(detailsText).not.toContain('grants.deadlines');

    fireEvent.click(screen.getByRole('button', { name: 'Run now' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove card' }));
    expect(onRunNow).toHaveBeenCalledTimes(1);
    expect(onRemove).toHaveBeenCalledTimes(1);

    rerender(<V8TaskCard mode="installed" task={TASK} visibility="summary" onRunNow={onRunNow} />);
    expect(screen.getByTestId('v8-task-card').textContent).toContain('Summary access');
    expect(screen.getByRole('button', { name: 'Run now' })).toBeDisabled();
  });
});
