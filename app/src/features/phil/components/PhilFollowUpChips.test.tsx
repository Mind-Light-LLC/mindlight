import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { PhilUiAction, PhilUiActionGate } from '../runtime/philEnvelope';
import { PhilFollowUpChips, dockedFollowUps, isDockedFollowUp } from './PhilFollowUpChips';

const gate = (availability: PhilUiActionGate['availability']): PhilUiActionGate => ({
  activityKey: 'phil.followup',
  availability,
  reasonCode: 'ok',
  reasonText: '',
  upgradePath: null,
  requestAccessHint: null,
});

const followUp = (label: string, blocked = false): PhilUiAction => ({
  type: 'seed_followup',
  label,
  prompt: `${label}, please`,
  submit: false,
  gate: gate(blocked ? 'blocked' : 'available'),
});

const uploadFile: PhilUiAction = {
  type: 'open_file_upload',
  label: 'Upload files here',
  scope: 'grants',
  gate: gate('available'),
};

const connectDrive: PhilUiAction = {
  type: 'open_integration_connect',
  label: 'Connect Google Drive',
  provider: 'googledrive',
  gate: gate('available'),
};

const navigate: PhilUiAction = {
  type: 'navigate_mode',
  label: 'Open Donors',
  modeKey: 'donors',
  gate: gate('available'),
};

describe('dockedFollowUps', () => {
  it('docks up to three available executable and follow-up actions from the latest answer', () => {
    const messages = [
      { role: 'assistant', uiActions: [followUp('Old one')] },
      { role: 'user', content: 'How can I share our grant documents?' },
      {
        role: 'assistant',
        uiActions: [
          uploadFile,
          connectDrive,
          followUp('Blocked one', true),
          navigate,
          followUp('A fourth'),
        ],
      },
    ];
    expect(dockedFollowUps(messages).map((action) => action.label)).toEqual([
      'Upload files here',
      'Connect Google Drive',
      'Open Donors',
    ]);
  });

  it('offers nothing once the person has answered, or while the answer streams', () => {
    expect(
      dockedFollowUps([{ role: 'assistant', uiActions: [followUp('A')] }, { role: 'user' }]),
    ).toEqual([]);
    expect(
      dockedFollowUps([{ role: 'assistant', uiActions: [followUp('A')], streamingJobId: 'job-1' }]),
    ).toEqual([]);
    expect(dockedFollowUps([])).toEqual([]);
  });

  it('marks all available uiActions as docked and keeps blocked ones in the thread', () => {
    expect(isDockedFollowUp(followUp('A'))).toBe(true);
    expect(isDockedFollowUp(uploadFile)).toBe(true);
    expect(isDockedFollowUp(connectDrive)).toBe(true);
    expect(isDockedFollowUp(navigate)).toBe(true);
    expect(isDockedFollowUp(followUp('B', true))).toBe(false);
  });
});

describe('PhilFollowUpChips', () => {
  const actions: PhilUiAction[] = [uploadFile, connectDrive, followUp('Compare with October')];

  it('renders icons inside chips, runs executable actions directly, and submits seed_followup', () => {
    const onExecuteUiAction = vi.fn();
    render(<PhilFollowUpChips actions={actions} onExecuteUiAction={onExecuteUiAction} />);
    const group = screen.getByRole('group', { name: 'Suggested follow-ups' });
    expect(group.querySelectorAll('svg')).toHaveLength(3);

    fireEvent.click(screen.getByRole('button', { name: 'Upload files here' }));
    expect(onExecuteUiAction).toHaveBeenCalledWith(uploadFile);

    fireEvent.click(screen.getByRole('button', { name: 'Compare with October' }));
    expect(onExecuteUiAction).toHaveBeenCalledWith({ ...actions[2], submit: true });
  });

  it('is inert while the composer is locked, and absent with nothing to offer', () => {
    const { rerender, container } = render(
      <PhilFollowUpChips actions={actions} disabled onExecuteUiAction={vi.fn()} />,
    );
    expect(screen.getByRole('button', { name: 'Upload files here' })).toBeDisabled();
    rerender(<PhilFollowUpChips actions={[]} onExecuteUiAction={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });
});
