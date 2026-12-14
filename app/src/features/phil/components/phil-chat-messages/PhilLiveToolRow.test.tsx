import React from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { PhilLiveToolStep } from '../../hooks/philLiveToolSteps';
import { PhilLiveToolRow } from './PhilLiveToolRow';

/**
 * The provenance pill. `toolSurfaceMap.ts` computes which dashboard tab each
 * read consulted and the Edge has shipped it on every tool frame since Slice D;
 * the client threw it away until 2026-09-04. These cases pin that it renders
 * when present and stays silent when absent, which is what keeps it provenance
 * rather than decoration.
 */

function step(overrides: Partial<PhilLiveToolStep> = {}): PhilLiveToolStep {
  return {
    toolInvocationId: 's-0',
    toolName: 'list_top_donors',
    label: 'checking your donors',
    status: 'done',
    toolClass: 'read',
    ok: true,
    ...overrides,
  };
}

describe('PhilLiveToolRow provenance', () => {
  it('names the dashboard tab the read consulted', () => {
    render(<PhilLiveToolRow step={step({ surface: 'Donors' })} />);
    const pill = screen.getByTestId('phil-live-tool-surface');
    expect(pill).toBeInTheDocument();
    expect(pill.textContent).toBe('Donors');
  });

  it('renders no pill for a tool outside the closed surface map', () => {
    render(<PhilLiveToolRow step={step({ toolName: 'read_grant_writing_skill' })} />);
    expect(screen.queryByTestId('phil-live-tool-surface')).toBeNull();
  });

  it('shows the friendly label alongside the surface, not instead of it', () => {
    render(<PhilLiveToolRow step={step({ surface: 'Finance', label: 'reading your finances' })} />);
    expect(screen.getByText('reading your finances')).toBeInTheDocument();
    expect(screen.getByTestId('phil-live-tool-surface').textContent).toBe('Finance');
  });

  it('renders the pill on a still-running row too', () => {
    render(
      <PhilLiveToolRow step={step({ status: 'running', ok: undefined, surface: 'Grants' })} />,
    );
    expect(screen.getByTestId('phil-live-tool-surface').textContent).toBe('Grants');
  });
});

describe('PhilLiveToolRow states (Phil 3.5)', () => {
  const ranking = { toolName: 'list_top_donors', label: 'Ranking your top donors' };

  it('running: the label ends in an ellipsis, with the spinner and no time yet', () => {
    render(
      <PhilLiveToolRow
        step={step({ ...ranking, status: 'running', ok: undefined, durationMs: 400 })}
      />,
    );
    expect(screen.getByText('Ranking your top donors…')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'In progress' })).toBeInTheDocument();
    expect(screen.queryByTestId('phil-live-tool-duration')).toBeNull();
  });

  it('done: the same words without the ellipsis, the surface and time, and a check', () => {
    render(<PhilLiveToolRow step={step({ ...ranking, surface: 'Donors', durationMs: 600 })} />);
    expect(screen.getByText('Ranking your top donors')).toBeInTheDocument();
    expect(screen.getByTestId('phil-live-tool-duration').textContent).toBe('0.6s');
    expect(screen.getByRole('img', { name: 'Done' })).toBeInTheDocument();
    expect(screen.getByTestId('phil-live-tool-row')).toHaveAttribute('data-status', 'done');
  });

  it('failed: reads "Couldn\'t ..." with a failed mark', () => {
    render(<PhilLiveToolRow step={step({ ...ranking, ok: false })} />);
    expect(screen.getByText("Couldn't rank your top donors")).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Failed' })).toBeInTheDocument();
    expect(screen.getByTestId('phil-live-tool-row')).toHaveAttribute('data-status', 'failed');
  });

  it('renders the progress note slot only when a note is present', () => {
    const { rerender } = render(<PhilLiveToolRow step={step(ranking)} />);
    expect(screen.queryByTestId('phil-step-progress-note')).toBeNull();
    rerender(<PhilLiveToolRow step={step({ ...ranking, progressNote: '   ' })} />);
    expect(screen.queryByTestId('phil-step-progress-note')).toBeNull();
    rerender(<PhilLiveToolRow step={step({ ...ranking, progressNote: 'I can see the gifts.' })} />);
    expect(screen.getByTestId('phil-step-progress-note').textContent).toBe('I can see the gifts.');
  });

  it('tapping the row opens the step detail, which names the class in words', () => {
    render(<PhilLiveToolRow step={step(ranking)} />);
    const toggle = screen.getByTestId('phil-live-tool-row-toggle');
    expect(screen.queryByTestId('phil-live-tool-detail')).toBeNull();
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByTestId('phil-live-tool-detail-class').textContent).toBe('Read');
  });
});
