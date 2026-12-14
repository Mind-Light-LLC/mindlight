import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { WorkspaceBuildHandoffPlan } from '@api/domains/workspaceAgency';
import type { PhilV3BackgroundTaskBlock } from '@/types/philV3Envelope';

const flag = vi.hoisted(() => ({ on: true }));
const seen = vi.hoisted(() => ({ blocks: [] as PhilV3BackgroundTaskBlock[] }));

vi.mock('@features/feature-flags', () => ({
  useOrgFeatureFlag: (key: string, orgId: string | null) =>
    key === 'agent_tasks' && Boolean(orgId) && flag.on,
}));
vi.mock('@contexts/WorkspaceDataContext', () => ({
  useWorkspaceDataOptional: () => ({ nonprofit: { id: 'np-1' } }),
}));
vi.mock('../blocks/PhilBackgroundTaskBlock', () => ({
  PhilBackgroundTaskBlock: ({ block }: { block: PhilV3BackgroundTaskBlock }) => {
    seen.blocks.push(block);
    return <button type="button">Start</button>;
  },
}));

import {
  estimateLine,
  handedOffLine,
  handoffTaskBlock,
  HANDOFF_LEAD,
  WorkspaceBuildHandoff,
} from './WorkspaceBuildHandoff';

const PLAN: WorkspaceBuildHandoffPlan = {
  title: 'Finish setting up Food Pantry',
  taskKind: 'workspace_build',
  steps: [
    'Build the Pantry stock card',
    'Import the volunteer sign-up sheet',
    'Stage each change for your review and say what still needs you',
  ],
  estimatedMinutes: 6,
  instructions: 'Finish setting up the workspace page "Food Pantry".',
  allowedActions: ['stage_widget_create'],
  handedOffCards: ['Pantry stock'],
};

describe('WorkspaceBuildHandoff', () => {
  beforeEach(() => {
    flag.on = true;
    seen.blocks = [];
  });

  it('builds the background task block from the plan, with nothing started', () => {
    const block = handoffTaskBlock(PLAN);
    expect(block).toEqual({
      kind: 'background_task',
      title: PLAN.title,
      taskKind: 'workspace_build',
      steps: PLAN.steps,
      estimatedMinutes: 6,
      notifyChannels: ['inbox'],
      instructions: PLAN.instructions,
      allowedActions: ['stage_widget_create'],
    });
    expect(block).not.toHaveProperty('taskId');
  });

  it('with agent_tasks on, shows the task card, which still needs a Start click', () => {
    render(<WorkspaceBuildHandoff handoff={PLAN} />);
    expect(screen.getByTestId('workspace-build-handoff')).toHaveTextContent(HANDOFF_LEAD);
    expect(screen.getByText(/Nothing runs until you press Start/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();
    expect(seen.blocks).toHaveLength(1);
    expect(seen.blocks[0]?.taskKind).toBe('workspace_build');
    expect(screen.getByText(/Pantry stock card is left for this task/)).toBeInTheDocument();
  });

  it('with agent_tasks off, says what is left and offers no button', () => {
    flag.on = false;
    render(<WorkspaceBuildHandoff handoff={PLAN} />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(seen.blocks).toHaveLength(0);
    const list = screen.getByRole('list', { name: 'Left to do' });
    expect(list.querySelectorAll('li')).toHaveLength(3);
    expect(screen.getByText('About 6 minutes of work.')).toBeInTheDocument();
  });

  it('words the plain lines without dashes', () => {
    expect(handedOffLine([])).toBeNull();
    expect(handedOffLine(['A', 'B'])).toContain('A, B cards are');
    expect(estimateLine(1)).toBe('About 1 minute of work.');
    const all = [handedOffLine(['A']), estimateLine(3), HANDOFF_LEAD].join(' ');
    expect(all).not.toMatch(new RegExp(`[${String.fromCharCode(0x2014, 0x2013)}]`));
  });
});
