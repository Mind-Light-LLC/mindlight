import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

/**
 * The verdict window's honesty about a partial scaffold.
 *
 * Every post-parse intake step continues on failure so the grant row stays
 * reachable, and until 2026-09-01 those failures were console.warn only: the
 * window said done while zero sections had been written, and offered "Accept
 * and open workspace" for a workspace with nothing in it. These tests hold the
 * fix: a failed step is named in reader terms, a failed scaffold changes the
 * accept copy, and a failed intake offers Try again when a retry is wired.
 */

vi.mock('../hooks/useGrantEligibilityDecisions', () => ({
  useGrantEligibilityDecisions: () => ({
    decisions: [],
    loading: false,
    error: null,
    refetch: vi.fn(),
  }),
}));

import NofoIntakeModal from './NofoIntakeModal';
import { NOFO_STEP_FAILURE_COPY, type NofoStepOutcome } from '../hooks/nofoStepOutcomes';

function renderModal(overrides: Partial<React.ComponentProps<typeof NofoIntakeModal>> = {}) {
  return render(
    <NofoIntakeModal
      open
      status="done"
      fileName="hrsa-26-086.pdf"
      grantTitle="HRSA-26-086"
      applicationId="app-1"
      onDiscard={vi.fn()}
      onCreateWorkspace={vi.fn()}
      {...overrides}
    />,
  );
}

const failed = (step: NofoStepOutcome['step']): NofoStepOutcome => ({
  step,
  ok: false,
  message: 'rls denied',
});
const finished = (step: NofoStepOutcome['step']): NofoStepOutcome => ({
  step,
  ok: true,
  message: null,
});

describe('NofoIntakeModal step-outcome honesty', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows no unfinished block when every step finished', () => {
    renderModal({
      stepOutcomes: [
        'scaffold',
        'timeline',
        'eligibility',
        'requirements',
        'decisions',
        'audit',
      ].map((step) => finished(step as NofoStepOutcome['step'])),
    });
    expect(screen.queryByTestId('nofo-unfinished-steps')).not.toBeInTheDocument();
    expect(screen.getByTestId('nofo-create-workspace')).toHaveTextContent(
      'Accept and open workspace',
    );
  });

  it('names each failed step in reader terms', () => {
    renderModal({
      stepOutcomes: [failed('scaffold'), finished('timeline'), failed('requirements')],
    });
    const block = screen.getByTestId('nofo-unfinished-steps');
    expect(block).toHaveTextContent('What did not finish');
    expect(block).toHaveTextContent(NOFO_STEP_FAILURE_COPY.scaffold);
    expect(block).toHaveTextContent(NOFO_STEP_FAILURE_COPY.requirements);
    expect(block).not.toHaveTextContent(NOFO_STEP_FAILURE_COPY.timeline);
  });

  it('does not repeat a failed eligibility run in the block: the verdict panel narrates it', () => {
    renderModal({
      analysisError: 'We could not finish the eligibility check.',
      stepOutcomes: [finished('scaffold'), failed('eligibility')],
    });
    expect(screen.queryByTestId('nofo-unfinished-steps')).not.toBeInTheDocument();
    expect(screen.getByTestId('nofo-verdict-panel')).toHaveAttribute('data-verdict', 'error');
  });

  it('changes the accept copy when the scaffold failed, without blocking accept', () => {
    renderModal({ stepOutcomes: [failed('scaffold')] });
    const accept = screen.getByTestId('nofo-create-workspace');
    // The grant row exists either way, so accept stays available; it just stops
    // promising deliverables the workspace does not have.
    expect(accept).toBeEnabled();
    expect(accept).toHaveTextContent('Accept and open empty workspace');
  });

  it('renders Try again on an intake failure when a retry is wired', () => {
    const onRetry = vi.fn();
    renderModal({ status: 'error', intakeError: 'Connection error.', onRetry });
    screen.getByText('Try again').click();
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
