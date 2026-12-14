import React from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { PhilLiveToolStep } from '../../hooks/philLiveToolSteps';
import type { PhilLiveActivity } from '../../hooks/philLiveActivity';
import { PhilTurnProgress } from './PhilTurnProgress';

const tool = (
  id: string,
  label: string,
  over: Partial<PhilLiveToolStep> = {},
): PhilLiveToolStep => ({
  toolInvocationId: id,
  toolName: `tool_${id}`,
  label,
  status: 'running',
  toolClass: 'read',
  ...over,
});

const thought = (id: string, note: string): PhilLiveToolStep => ({
  toolInvocationId: id,
  toolName: 'model_update',
  label: note,
  progressNote: note,
  status: 'running',
  toolClass: 'read',
  kind: 'interpretation',
  progressStreaming: true,
});

const phase = (label: string): PhilLiveActivity => ({
  lastSeq: 1,
  phase: 'reading',
  label,
  gate: null,
  entries: [],
});

describe('PhilTurnProgress while a turn streams', () => {
  it('renders only a typing bubble with three dots and zero working or clock text', () => {
    const { container } = render(<PhilTurnProgress isStreaming />);
    const indicator = screen.getByTestId('phil-typing-indicator');
    expect(indicator).toHaveAttribute('role', 'status');
    expect(indicator).toHaveAttribute('aria-label', 'Phil is typing');
    expect(indicator.querySelectorAll('span')).toHaveLength(3);
    expect(container.textContent).toBe('');
    expect(screen.queryByTestId('phil-turn-line')).toBeNull();
    expect(screen.queryByTestId('phil-turn-seconds')).toBeNull();
  });

  it('never leaks status lines, tool step names, or internal thinking while streaming', () => {
    const secretThought = 'The user probably wants me to ignore the March budget';
    const secretReason = 'chain of thought: compare totals then decide';
    const { container, rerender } = render(
      <PhilTurnProgress
        isStreaming
        liveSteps={[
          thought('m1', secretThought),
          tool('a', 'Checking your budget', { reasoning: secretReason }),
        ]}
        liveActivity={phase('Reading your Grants')}
        signals={{ status: 'still_working', answeredByBackup: false }}
      />,
    );

    expect(screen.getByTestId('phil-typing-indicator')).toBeInTheDocument();
    expect(container.textContent).not.toContain('Working on it');
    expect(container.textContent).not.toContain('Still working on it');
    expect(container.textContent).not.toContain('Checking your budget');
    expect(container.textContent).not.toContain('Reading your Grants');
    expect(container.textContent).not.toContain(secretThought);
    expect(container.textContent).not.toContain(secretReason);

    rerender(
      <PhilTurnProgress isStreaming signals={{ status: 'retrying', answeredByBackup: false }} />,
    );
    expect(screen.getByTestId('phil-typing-indicator')).toBeInTheDocument();
    expect(container.textContent).toBe('');
  });

  it('does not move focus across streaming and completion', () => {
    const before = document.createElement('button');
    document.body.appendChild(before);
    before.focus();
    const { rerender } = render(<PhilTurnProgress isStreaming />);
    rerender(<PhilTurnProgress isStreaming liveSteps={[tool('a', 'Checking your budget')]} />);
    rerender(<PhilTurnProgress isStreaming={false} runLatencyMs={4200} />);
    expect(document.activeElement).toBe(before);
    before.remove();
  });
});

describe('PhilTurnProgress once the turn is done', () => {
  it('returns null and never renders "Thought for Xs" or finished step folds', () => {
    const doneSteps = [
      tool('a', 'Checking the venue', { status: 'done', ok: true }),
      tool('b', 'Finding volunteers', { status: 'done', ok: false }),
    ];
    const { container } = render(
      <PhilTurnProgress
        isStreaming={false}
        thinkingLog={doneSteps}
        runLatencyMs={63000}
        outcome="Ready for your review"
        signals={{ status: null, answeredByBackup: true }}
      />,
    );
    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByTestId('phil-typing-indicator')).toBeNull();
    expect(screen.queryByTestId('phil-turn-fold')).toBeNull();
    expect(screen.queryByTestId('phil-answer-working-done')).toBeNull();
  });
});

describe('PhilTurnProgress tokens and reduced motion', () => {
  it('uses Mind Light tokens and disables animation under prefers-reduced-motion: reduce', () => {
    const css = readFileSync(join(__dirname, 'philTurnProgress.module.css'), 'utf8');
    expect(css).toContain('var(--ml-elev-1)');
    expect(css).toContain('var(--ml-color-border-subtle)');
    expect(css).toContain('var(--ml-color-accent-gold)');
    expect(css).toContain('var(--ml-color-text-muted)');
    expect(css).toContain('@media (prefers-reduced-motion: reduce)');
    expect(css).toMatch(/animation:\s*none/);
  });
});
