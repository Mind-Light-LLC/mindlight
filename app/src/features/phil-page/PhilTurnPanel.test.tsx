import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { ActivityRow } from './philPageActivity';
import { PhilTurnPanel } from './PhilTurnPanel';

const now = new Date(2026, 10, 13, 21, 0);

const row: ActivityRow = {
  id: 't1',
  createdAt: new Date(2026, 10, 13, 20, 12).toISOString(),
  who: 'Dana Ruiz',
  door: 'SMS',
  asked: 'How much is left',
  question: 'How much is left on the Rivertown grant?',
  reply: null,
  result: { kind: 'completed', label: 'Answered', tone: 'done', reason: null },
  sessionKey: 'dana|sms',
  latencyMs: null,
  citationCount: null,
};

describe('PhilTurnPanel', () => {
  it('asks for a choice before any turn is chosen', () => {
    render(<PhilTurnPanel row={null} now={now} />);
    expect(screen.getByRole('heading', { name: 'Choose a turn' })).toBeTruthy();
  });

  it('says what the log does not hold instead of inventing it', () => {
    render(<PhilTurnPanel row={row} now={now} />);
    expect(screen.getByText('How much is left on the Rivertown grant?')).toBeTruthy();
    expect(screen.getByTestId('phil-turn-reply').textContent).toBe(
      'No reply is recorded for this turn.',
    );
    expect(screen.getByText('The turn log does not say why.')).toBeTruthy();
    expect(screen.getAllByText('Not recorded')).toHaveLength(2);
    expect(screen.queryByText('0')).toBeNull();
    expect(screen.getByText('SMS')).toBeTruthy();
  });
});
