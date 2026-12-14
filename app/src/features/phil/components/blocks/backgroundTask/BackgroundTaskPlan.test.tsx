import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { PhilV3BackgroundTaskBlock } from '@/types/philV3Envelope';
import { BackgroundTaskPlan } from './BackgroundTaskPlan';
import { NOTIFY_SETTINGS_PATH, type OptionalChannel } from './backgroundTaskModel';

const BLOCK: PhilV3BackgroundTaskBlock = {
  kind: 'background_task',
  title: 'Clean the donor list',
  taskKind: 'donor_cleanup',
  steps: ['Find duplicates', 'Queue merges'],
  estimatedMinutes: 0,
  notifyChannels: ['inbox', 'email'],
};

function renderPlan(over: Partial<Parameters<typeof BackgroundTaskPlan>[0]> = {}) {
  const props = {
    block: BLOCK,
    offered: ['text', 'email'] as OptionalChannel[],
    prefsLoading: false,
    starting: false,
    error: null,
    onStart: vi.fn(),
    follow: vi.fn(),
    ...over,
  };
  render(<BackgroundTaskPlan {...props} />);
  return props;
}

describe('BackgroundTaskPlan', () => {
  it('starts with Phil suggestion and the person can change it', () => {
    const props = renderPlan();
    expect(screen.getByTestId('phil-block-background-task')).toHaveTextContent('2 steps');
    expect(screen.getByRole('button', { name: '✓ Email' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Text' }));
    fireEvent.click(screen.getByRole('button', { name: '✓ Email' }));
    fireEvent.click(screen.getByTestId('phil-block-background-task-start'));
    expect(props.onStart).toHaveBeenCalledWith(['text']);
    expect(screen.queryByRole('button', { name: 'Turn on in Settings' })).toBeNull();
  });

  it('links to Settings when text and email are both off', () => {
    const props = renderPlan({ offered: [] });
    expect(screen.getByTestId('phil-block-background-task-notify')).toHaveTextContent(
      'Text and Email are off for you.',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Turn on in Settings' }));
    expect(props.follow).toHaveBeenCalledWith(NOTIFY_SETTINGS_PATH);
    fireEvent.click(screen.getByTestId('phil-block-background-task-start'));
    expect(props.onStart).toHaveBeenCalledWith([]);
  });

  it('holds the settings line while prefs load', () => {
    renderPlan({ offered: [], prefsLoading: true });
    expect(screen.queryByRole('button', { name: 'Turn on in Settings' })).toBeNull();
  });

  it('shows the pending start and a refused start', () => {
    renderPlan({ starting: true, error: 'Your team access could not be checked.' });
    expect(screen.getByTestId('phil-block-background-task-start')).toHaveTextContent('Starting...');
    expect(screen.getByTestId('phil-block-background-task-start')).toBeDisabled();
    expect(screen.getByRole('alert')).toHaveTextContent('could not be checked');
  });
});
