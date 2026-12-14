import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { PhilRestingBriefState } from '../hooks/usePhilRestingBrief';
import { PhilStateProvider, usePhilMessages } from '../contexts/PhilStateContext';
import { PhilOpenerSeed } from './PhilOpenerSeed';

const briefState = vi.hoisted(() => ({
  current: {
    headline: '',
    allClear: true,
    items: [],
    totalCount: 0,
    loading: false,
    error: false,
  } as PhilRestingBriefState,
}));

vi.mock('../hooks/usePhilRestingBrief', () => ({
  usePhilRestingBrief: () => briefState.current,
}));

const RUNTIME = {
  userProfile: { display_name: 'Dishant Pujara' },
  conversation: { session_title: 'Q4 board report' },
};

function Transcript() {
  const messages = usePhilMessages();
  return (
    <ol>
      {messages.map((m, i) => (
        <li key={i} data-role={m.role}>
          {typeof m.content === 'string' ? m.content : ''}
        </li>
      ))}
    </ol>
  );
}

function renderSeed(runtime: unknown, disabled = false) {
  return render(
    <PhilStateProvider>
      <PhilOpenerSeed assistantRuntime={runtime} userName={null} disabled={disabled} />
      <Transcript />
    </PhilStateProvider>,
  );
}

describe('PhilOpenerSeed', () => {
  beforeEach(() => {
    briefState.current = {
      ...briefState.current,
      items: [],
      totalCount: 0,
      loading: false,
      error: false,
    };
  });

  it('posts one assistant opener built from approvals and memory', () => {
    briefState.current = {
      ...briefState.current,
      items: [
        {
          id: 'wi-1',
          source: 'approval',
          title: 'Approve Parsons LOI packet ($100,000)',
          subtitle: null,
          targetTab: 'grants',
          sortKey: 1,
          routedToViewer: true,
        },
      ],
      totalCount: 1,
    };
    renderSeed(RUNTIME);
    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toHaveAttribute('data-role', 'assistant');
    expect(rows[0].textContent).toMatch(/^Good (morning|afternoon|evening), Dishant\./);
    expect(rows[0].textContent).toContain(
      'Approve Parsons LOI packet ($100,000) is waiting on your approval.',
    );
    expect(rows[0].textContent).toContain('Last time we were working on "Q4 board report".');
  });

  it('waits for the runtime and for the approvals read', () => {
    briefState.current = { ...briefState.current, loading: true };
    const first = renderSeed(RUNTIME);
    expect(screen.queryAllByRole('listitem')).toHaveLength(0);
    first.unmount();

    briefState.current = { ...briefState.current, loading: false };
    renderSeed(null);
    expect(screen.queryAllByRole('listitem')).toHaveLength(0);
  });

  it('never claims an empty queue when the approvals read failed', () => {
    briefState.current = { ...briefState.current, error: true };
    renderSeed(RUNTIME);
    const text = screen.getByRole('listitem').textContent ?? '';
    expect(text).not.toContain('Nothing needs your sign-off');
    expect(text).toContain('Q4 board report');
  });

  it('stays silent on a read-only shared thread', () => {
    renderSeed(RUNTIME, true);
    expect(screen.queryAllByRole('listitem')).toHaveLength(0);
  });
});
