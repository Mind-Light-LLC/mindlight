import type { ReactNode } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import type { LoopHeartbeatRow } from '@api';

const mocks = vi.hoisted(() => ({
  workspace: { isPlatformAdmin: false } as { isPlatformAdmin?: boolean },
  listRecent: vi.fn(),
}));
vi.mock('@api', () => ({
  LOOP_HEARTBEAT_LIMIT: 200,
  loopHeartbeatApi: { listRecent: mocks.listRecent },
}));
vi.mock('@contexts/WorkspaceContext', () => ({ useWorkspace: () => mocks.workspace }));
// PhilPageCards (for CardHead) imports agent-tasks, which needs the real @api.
vi.mock('@features/agent-tasks', () => ({ workspaceLabelForTab: () => '' }));

import { PhilLoopHealthCard, PhilLoopHealthSection } from './PhilLoopHealthCard';

const now = new Date('2026-12-02T03:00:00Z');
let id = 0;
const row = (
  probe: string,
  status: string,
  minutesAgo: number,
  detail: Record<string, unknown> = {},
  latencyMs: number | null = null,
): LoopHeartbeatRow => ({
  id: (id += 1),
  probe,
  status,
  latencyMs,
  detail,
  createdAt: new Date(now.getTime() - minutesAgo * 60_000).toISOString(),
});

const ready = (rows: LoopHeartbeatRow[], total: number | null = rows.length) =>
  ({ kind: 'ready', result: { rows, total } }) as const;

function stepRow(label: string): HTMLElement {
  const item = screen.getByText(label).closest('li');
  if (!item) throw new Error(`no row for ${label}`);
  return item;
}

describe('PhilLoopHealthCard', () => {
  it('shows pass, fail and not built for each step, with times and first text in seconds', () => {
    render(
      <PhilLoopHealthCard
        now={now}
        onRetry={vi.fn()}
        state={ready([
          row('loop:memory', 'pass', 16, { loop_status: 'pass' }, 420),
          row('loop:send_outbox', 'idle', 16, {
            loop_status: 'not_built',
            not_built_reason: 'No outbox sender yet',
          }),
          row('loop-ui:ask_question', 'fail', 10, {
            verdict: 'fail',
            problems: ['typing bubble not within 1 s'],
            typingMs: 1400,
            firstTextMs: 3400,
            fullMs: 12_000,
          }),
        ])}
      />,
    );
    expect(screen.getByTestId('phil-loop-summary').textContent).toContain(
      '1 passed, 1 failed, 1 not built yet.',
    );
    expect(screen.getByTestId('phil-loop-summary').textContent).toContain('10 min ago');
    expect(screen.getByTestId('phil-loop-speed').textContent).toBe(
      'First text in 3.4 s · typing bubble in 1.4 s · full answer in 12.0 s',
    );
    expect(within(stepRow('Memory saved')).getByText('Passed')).toBeTruthy();
    expect(stepRow('Memory saved').textContent).toContain('0.4 s');
    expect(within(stepRow('Outbox sends')).getByText('Not built yet')).toBeTruthy();
    expect(stepRow('Outbox sends').textContent).toContain('No outbox sender yet');
    const failed = stepRow('Question answered');
    expect(within(failed).getByText('Failed').getAttribute('data-tone')).toBe('fail');
    expect(failed.textContent).toContain('typing bubble not within 1 s');
    expect(screen.getByText('Platform check')).toBeTruthy();
    expect(screen.getByText('Browser journey')).toBeTruthy();
    expect(screen.queryByText(/Stale/)).toBeNull();
  });

  it('says No runs yet when there are no rows', () => {
    render(<PhilLoopHealthCard now={now} onRetry={vi.fn()} state={ready([])} />);
    expect(screen.getByText(/^No runs yet\./)).toBeTruthy();
    expect(screen.queryByTestId('phil-loop-summary')).toBeNull();
  });

  it('says the last run is stale when nothing ran in two hours', () => {
    render(
      <PhilLoopHealthCard
        now={now}
        onRetry={vi.fn()}
        state={ready([row('loop:memory', 'pass', 180, { loop_status: 'pass' })])}
      />,
    );
    const summary = screen.getByTestId('phil-loop-summary').textContent ?? '';
    expect(summary).toContain('Stale: the last run was 3 h ago');
    expect(summary).toContain('Nothing has run in the last 2 hours.');
    expect(stepRow('Memory saved').textContent).toContain('over 2 hours old (3 h ago)');
    expect(screen.getByTestId('phil-loop-speed').textContent).toBe(
      'First text: no browser journey has run yet.',
    );
  });

  it('says when results were left out, and when first text was not measured', () => {
    render(
      <PhilLoopHealthCard
        now={now}
        onRetry={vi.fn()}
        state={ready([row('loop-ui:ask_question', 'pass', 5, { verdict: 'pass' }, 9000)], 340)}
      />,
    );
    expect(screen.getByText('Built from the newest 1 of 340 results.')).toBeTruthy();
    expect(screen.getByTestId('phil-loop-speed').textContent).toBe(
      'First text in not measured · typing bubble in not measured · full answer in 9.0 s',
    );
  });

  it('separates loading from a failed read, which offers a retry', () => {
    const onRetry = vi.fn();
    const { unmount } = render(
      <PhilLoopHealthCard now={now} onRetry={onRetry} state={{ kind: 'loading' }} />,
    );
    expect(screen.queryByText(/No runs yet/)).toBeNull();
    unmount();
    render(<PhilLoopHealthCard now={now} onRetry={onRetry} state={{ kind: 'error' }} />);
    expect(screen.getByText('The loop results did not load.')).toBeTruthy();
    expect(screen.queryByText(/No runs yet/)).toBeNull();
    fireEvent.click(screen.getByRole('button'));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});

describe('PhilLoopHealthSection', () => {
  const wrap = (node: ReactNode) => (
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      {node}
    </QueryClientProvider>
  );

  it('shows nothing and reads nothing for anyone but a platform admin', () => {
    mocks.workspace = { isPlatformAdmin: false };
    mocks.listRecent.mockReset();
    render(wrap(<PhilLoopHealthSection now={now} />));
    expect(screen.queryByTestId('phil-loop-health')).toBeNull();
    expect(mocks.listRecent).not.toHaveBeenCalled();
  });

  it('reads the loop rows for a platform admin', async () => {
    mocks.workspace = { isPlatformAdmin: true };
    mocks.listRecent.mockReset().mockResolvedValue({
      rows: [row('loop:memory', 'pass', 5, { loop_status: 'pass' })],
      total: 1,
    });
    render(wrap(<PhilLoopHealthSection now={now} />));
    expect(await screen.findByText('Memory saved')).toBeTruthy();
    expect(mocks.listRecent).toHaveBeenCalledTimes(1);
  });
});
