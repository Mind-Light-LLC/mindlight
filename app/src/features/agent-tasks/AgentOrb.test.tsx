import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { AgentOrb, orbPhaseDelaySeconds } from './AgentOrb';

const h = vi.hoisted(() => ({
  accentForTab: vi.fn((tabId: string) => (tabId === 'programs' ? '#059669' : '#D4AF37')),
}));

vi.mock('@features/phil', () => ({
  accentForTab: h.accentForTab,
}));

describe('AgentOrb', () => {
  it('is a button with a full accessible name and activates with the task id', () => {
    const onActivate = vi.fn();
    render(
      <AgentOrb
        taskId="job:job-1"
        title="Grant discovery scan"
        workspaceTabId="programs"
        phase="running"
        reducedMotion={false}
        onActivate={onActivate}
      />,
    );

    const orb = screen.getByRole('button', {
      name: 'Programs task running: Grant discovery scan. Open in Tasks.',
    });
    fireEvent.click(orb);
    expect(onActivate).toHaveBeenCalledWith('job:job-1');
  });

  it('tints from the workspace accent token, never a hardcoded hex', () => {
    render(
      <AgentOrb
        taskId="job:job-1"
        title="Grant discovery scan"
        workspaceTabId="programs"
        phase="running"
        reducedMotion={false}
        onActivate={vi.fn()}
      />,
    );
    expect(h.accentForTab).toHaveBeenCalledWith('programs');
    const orb = screen.getByTestId('agent-orb-job:job-1');
    expect(orb.style.getPropertyValue('--orb-accent')).toBe('#059669');
  });

  it('bounces only while running with motion allowed', () => {
    const { rerender } = render(
      <AgentOrb
        taskId="job:job-1"
        title="Scan"
        workspaceTabId="programs"
        phase="running"
        reducedMotion={false}
        onActivate={vi.fn()}
      />,
    );
    expect(screen.getByTestId('agent-orb-job:job-1')).toHaveAttribute('data-orb-motion', 'bounce');

    rerender(
      <AgentOrb
        taskId="job:job-1"
        title="Scan"
        workspaceTabId="programs"
        phase="running"
        reducedMotion
        onActivate={vi.fn()}
      />,
    );
    expect(screen.getByTestId('agent-orb-job:job-1')).toHaveAttribute('data-orb-motion', 'static');
  });

  it('shows clean flat line icons for running, done, and failed phases without 3D eyes', () => {
    const { rerender } = render(
      <AgentOrb
        taskId="job:job-1"
        title="Scan"
        workspaceTabId="programs"
        phase="running"
        reducedMotion={false}
        onActivate={vi.fn()}
      />,
    );
    expect(screen.getByTestId('agent-icon-running')).toBeInTheDocument();
    expect(screen.queryByTestId('agent-eyes-normal')).toBeNull();
    expect(screen.queryByTestId('agent-eyes-curious')).toBeNull();
    expect(screen.queryByTestId('agent-eyes-happy')).toBeNull();

    rerender(
      <AgentOrb
        taskId="job:job-1"
        title="Scan"
        workspaceTabId="programs"
        phase="done"
        reducedMotion={false}
        onActivate={vi.fn()}
      />,
    );
    expect(screen.getByTestId('agent-orb-job:job-1')).toHaveAttribute('data-orb-phase', 'done');
    expect(screen.getByTestId('agent-icon-done')).toBeInTheDocument();

    rerender(
      <AgentOrb
        taskId="job:job-1"
        title="Scan"
        workspaceTabId="programs"
        phase="failed"
        reducedMotion={false}
        onActivate={vi.fn()}
      />,
    );
    expect(screen.getByTestId('agent-orb-job:job-1')).toHaveAttribute('data-orb-phase', 'failed');
    expect(screen.getByTestId('agent-icon-failed')).toBeInTheDocument();
  });

  it('derives a deterministic bounce phase offset from the task id', () => {
    expect(orbPhaseDelaySeconds('job:job-1')).toBe(orbPhaseDelaySeconds('job:job-1'));
    expect(orbPhaseDelaySeconds('a')).toBeGreaterThanOrEqual(0);
    expect(orbPhaseDelaySeconds('a')).toBeLessThan(1.2);
  });

  it('preserves kineticEmotion data attribute without rendering digital eyes', () => {
    const { rerender } = render(
      <AgentOrb
        taskId="job:job-1"
        title="Scan"
        workspaceTabId="programs"
        phase="running"
        kineticEmotion="nodding"
        reducedMotion={false}
        onActivate={vi.fn()}
      />,
    );
    expect(screen.getByTestId('agent-orb-job:job-1')).toHaveAttribute(
      'data-orb-emotion',
      'nodding',
    );
    expect(screen.queryByTestId('agent-eyes-curious')).toBeNull();

    rerender(
      <AgentOrb
        taskId="job:job-1"
        title="Scan"
        workspaceTabId="programs"
        phase="running"
        kineticEmotion="blooming"
        reducedMotion={false}
        onActivate={vi.fn()}
      />,
    );
    expect(screen.getByTestId('agent-orb-job:job-1')).toHaveAttribute(
      'data-orb-emotion',
      'blooming',
    );
    expect(screen.queryByTestId('agent-eyes-happy')).toBeNull();
  });

  it('renders hover card with title, current step, and timer when hovered or focused', () => {
    render(
      <AgentOrb
        taskId="job:job-1"
        title="Stripe ledger sync"
        workspaceTabId="programs"
        phase="running"
        currentStep="Matching transactions..."
        createdAt={new Date(Date.now() - 75000).toISOString()}
        reducedMotion={false}
        onActivate={vi.fn()}
      />,
    );

    const orb = screen.getByTestId('agent-orb-job:job-1');
    expect(screen.queryByTestId('agent-orb-card-job:job-1')).not.toBeInTheDocument();

    fireEvent.mouseEnter(orb);
    const card = screen.getByTestId('agent-orb-card-job:job-1');
    expect(card).toBeInTheDocument();
    expect(screen.getByText('Stripe ledger sync')).toBeInTheDocument();
    expect(screen.getByText('Matching transactions...')).toBeInTheDocument();
    expect(screen.getByText(/Active for 1m 15s/)).toBeInTheDocument();

    fireEvent.mouseLeave(orb);
    expect(screen.queryByTestId('agent-orb-card-job:job-1')).not.toBeInTheDocument();
  });

  it('cycles hover reaction state without repeating the same move twice', () => {
    render(
      <AgentOrb
        taskId="job:job-1"
        title="Stripe ledger sync"
        workspaceTabId="programs"
        phase="running"
        kineticEmotion="excited"
        reducedMotion={false}
        onActivate={vi.fn()}
      />,
    );

    const orb = screen.getByTestId('agent-orb-job:job-1');
    fireEvent.mouseEnter(orb);
    const firstReaction = orb.getAttribute('data-orb-hover-reaction');
    expect(firstReaction).toBeTruthy();

    fireEvent.mouseLeave(orb);
    fireEvent.mouseEnter(orb);
    const secondReaction = orb.getAttribute('data-orb-hover-reaction');
    expect(secondReaction).toBeTruthy();
    expect(secondReaction).not.toBe(firstReaction);
  });
});
