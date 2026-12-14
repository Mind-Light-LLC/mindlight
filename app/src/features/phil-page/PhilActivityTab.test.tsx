import { fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { PhilActivityTab } from './PhilActivityTab';
import type { ActivityRow, TurnLabel } from './philPageActivity';
import type { PhilPageLog } from './usePhilPageData';

const now = new Date(2026, 10, 13, 21, 0);

const answered: TurnLabel = {
  kind: 'answered',
  label: 'Answered',
  tone: 'done',
  reason: 'Phil cited 2 records.',
};
const LABELS: Record<string, TurnLabel> = {
  answered,
  waiting: { kind: 'waiting', label: 'Waiting on you', tone: 'wait', reason: null },
  health_check: { kind: 'health_check', label: 'Automatic check', tone: 'off', reason: null },
};

const row = (n: number, kind: string): ActivityRow => ({
  id: `t${n}`,
  createdAt: new Date(2026, 10, 13, 20, 30 - n).toISOString(),
  who: 'Dana Ruiz',
  door: 'Workspace',
  asked: `Question ${n}`,
  question: `Question ${n}`,
  reply: `Reply ${n}`,
  result: LABELS[kind] ?? answered,
  sessionKey: 'dana|web',
  latencyMs: 2400,
  citationCount: 2,
});

const log = (rows: ActivityRow[]): PhilPageLog => ({
  readable: true,
  rows,
  loading: false,
  error: false,
  hasMore: false,
  loadingMore: false,
  loadMore: vi.fn(),
  retry: vi.fn(),
});

function Harness({ rows }: { rows: ActivityRow[] }) {
  const [selected, setSelected] = useState<string | null>(null);
  return <PhilActivityTab log={log(rows)} now={now} selectedId={selected} onSelect={setSelected} />;
}

const rows = [row(1, 'answered'), row(2, 'waiting'), row(3, 'health_check'), row(4, 'answered')];
const filters = () => screen.getByRole('group', { name: 'Filter turns by label' });

describe('PhilActivityTab', () => {
  it('gives each label a pill with its count, and hides health checks by default', () => {
    render(<Harness rows={rows} />);
    expect(within(filters()).getByRole('button', { name: /^All\s*3$/ })).toBeTruthy();
    expect(within(filters()).getByRole('button', { name: /^Answered\s*2$/ })).toBeTruthy();
    expect(within(filters()).getByRole('button', { name: /^Waiting on you\s*1$/ })).toBeTruthy();
    expect(screen.queryByText('Question 3')).toBeNull();
    fireEvent.click(screen.getByLabelText('Show automatic health checks'));
    expect(screen.getByText('Question 3')).toBeTruthy();
    expect(within(filters()).getByRole('button', { name: /^Automatic check\s*1$/ })).toBeTruthy();
  });

  it('filters the list to one label', () => {
    render(<Harness rows={rows} />);
    const waiting = within(filters()).getByRole('button', { name: /^Waiting on you\s*1$/ });
    fireEvent.click(waiting);
    expect(waiting.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('Question 2')).toBeTruthy();
    expect(screen.queryByText('Question 1')).toBeNull();
  });

  it("opens the chosen turn in the panel with Phil's full reply, the label and its reason", () => {
    render(<Harness rows={rows} />);
    const panel = screen.getByTestId('phil-turn-panel');
    expect(within(panel).getByText(/^Select a turn/)).toBeTruthy();
    fireEvent.click(screen.getByText('Question 1').closest('button') as HTMLElement);
    expect(within(panel).getByRole('heading', { name: /^Turn at 8:29\sPM$/ })).toBeTruthy();
    expect(within(panel).getByText('Dana Ruiz asked')).toBeTruthy();
    expect(within(panel).getByTestId('phil-turn-reply').textContent).toBe('Reply 1');
    expect(within(panel).getByText('Phil cited 2 records.')).toBeTruthy();
    expect(within(panel).getByText('2.4 seconds')).toBeTruthy();
    expect(within(panel).getByText('2 records')).toBeTruthy();
  });

  it('shows no filters or panel to a viewer the read policy hands nothing', () => {
    render(
      <PhilActivityTab
        log={{ ...log(rows), readable: false }}
        now={now}
        selectedId={null}
        onSelect={vi.fn()}
      />,
    );
    expect(screen.queryByRole('group', { name: 'Filter turns by label' })).toBeNull();
    expect(screen.queryByTestId('phil-turn-panel')).toBeNull();
  });
});
