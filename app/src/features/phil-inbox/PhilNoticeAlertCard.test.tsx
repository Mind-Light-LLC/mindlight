import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { PhilNotice } from '@api';
import { PhilNoticeAlertCard } from './PhilNoticeAlertCard';

const NOW = () => new Date('2026-12-09T12:00:30Z');

const notice = (over: Partial<PhilNotice> = {}): PhilNotice => ({
  id: 'n1',
  sourceKind: 'task_run',
  title: 'Your Volunteers workspace is ready',
  body: '212 volunteers and 1,840 shifts imported. 3 rows need a look.',
  urgency: 'info',
  linkPath: '/dashboard?tab=home',
  readAt: null,
  createdAt: '2026-12-09T12:00:00Z',
  sms: { status: 'sent', at: '2026-12-09T12:00:05Z' },
  email: null,
  ...over,
});

describe('PhilNoticeAlertCard', () => {
  it('says Phil finished a task, what it was, and where else it went', () => {
    render(<PhilNoticeAlertCard notice={notice()} onOpen={vi.fn()} onLater={vi.fn()} now={NOW} />);
    const card = screen.getByTestId('phil-notice-alert');
    expect(card).toHaveAttribute('role', 'status');
    expect(card).toHaveAccessibleName('Phil finished a task');
    expect(card).toHaveTextContent('just now');
    expect(card).toHaveTextContent('Your Volunteers workspace is ready');
    expect(card).toHaveTextContent('212 volunteers and 1,840 shifts imported.');
    expect(card).toHaveTextContent('Also sent by text');
  });

  it('opens the notice or puts it off for later', () => {
    const onOpen = vi.fn();
    const onLater = vi.fn();
    const shown = notice();
    render(<PhilNoticeAlertCard notice={shown} onOpen={onOpen} onLater={onLater} now={NOW} />);
    fireEvent.click(screen.getByRole('button', { name: 'Open' }));
    expect(onOpen).toHaveBeenCalledWith(shown);
    fireEvent.click(screen.getByRole('button', { name: 'Later' }));
    expect(onLater).toHaveBeenCalledTimes(1);
  });

  it('labels a task link Open task, and offers no Open without a link', () => {
    const { rerender } = render(
      <PhilNoticeAlertCard
        notice={notice({ linkPath: '/dashboard?task=t-1' })}
        onOpen={vi.fn()}
        onLater={vi.fn()}
        now={NOW}
      />,
    );
    expect(screen.getByRole('button', { name: 'Open task' })).toBeInTheDocument();
    rerender(
      <PhilNoticeAlertCard
        notice={notice({ linkPath: null, sms: null })}
        onOpen={vi.fn()}
        onLater={vi.fn()}
        now={NOW}
      />,
    );
    expect(screen.queryByRole('button', { name: /^Open/ })).toBeNull();
    expect(screen.getByTestId('phil-notice-alert')).not.toHaveTextContent('Also sent by');
  });
});
