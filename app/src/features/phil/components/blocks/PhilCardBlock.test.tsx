import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PhilCardBlock } from './PhilCardBlock';
import type { PhilCardBlock as PhilCardBlockData } from '@/types/philEnvelope';
import type { TaskActionV1 } from '../../lam';

/** A door. Drives the "Open X" control since the card footer split. */
const NAV_ACTION: TaskActionV1 = {
  taskActionVersion: 1,
  stepIndex: 0,
  intent: 'Open grants',
  actionKind: 'navigate',
  target: 'grants',
  args: {},
  risk: 'read_only',
};

/** A commitment. Drives Apply. */
const COMMIT_ACTION: TaskActionV1 = {
  taskActionVersion: 1,
  stepIndex: 1,
  intent: 'Create the grant application',
  actionKind: 'assistant_action',
  target: 'grant-create',
  args: {},
  risk: 'commits_on_approve',
};

describe('PhilCardBlock', () => {
  it('delegates to the existing PhilCardRenderer (renders the card test-ids)', () => {
    const block: PhilCardBlockData = {
      kind: 'card',
      card: { id: 'c1', kind: 'summary', title: 'Program summary', summary: 'Three programs.' },
    };
    render(<PhilCardBlock block={block} />);
    expect(screen.getByTestId('phil-card')).toBeInTheDocument();
    expect(screen.getByText('Program summary')).toBeInTheDocument();
    expect(screen.getByTestId('phil-card-kind')).toHaveTextContent('summary');
  });

  it('threads onApplyActions / allowApply through to the renderer', () => {
    const onApply = vi.fn();
    const block: PhilCardBlockData = {
      kind: 'card',
      card: { id: 'c2', kind: 'cta', title: 'Continue', actions: [COMMIT_ACTION] },
    };
    render(<PhilCardBlock block={block} onApplyActions={onApply} allowApply />);
    const apply = screen.getByTestId('phil-card-apply');
    expect(apply).not.toBeDisabled();
    fireEvent.click(apply);
    expect(onApply).toHaveBeenCalledTimes(1);
    expect(onApply).toHaveBeenCalledWith([COMMIT_ACTION], block.card);
  });

  it('renders the apply affordance disabled when allowApply is false', () => {
    const block: PhilCardBlockData = {
      kind: 'card',
      card: { id: 'c3', kind: 'cta', title: 'Continue', actions: [COMMIT_ACTION] },
    };
    render(<PhilCardBlock block={block} onApplyActions={vi.fn()} allowApply={false} />);
    expect(screen.getByTestId('phil-card-apply')).toBeDisabled();
  });

  it('threads onNavigate through to the renderer', () => {
    const onNavigate = vi.fn();
    const block: PhilCardBlockData = {
      kind: 'card',
      card: { id: 'c4', kind: 'grant_match', title: 'Hewlett', actions: [NAV_ACTION] },
    };
    render(<PhilCardBlock block={block} onNavigate={onNavigate} allowApply />);
    fireEvent.click(screen.getByTestId('phil-card-nav'));
    expect(onNavigate).toHaveBeenCalledWith(NAV_ACTION, block.card);
  });
});
