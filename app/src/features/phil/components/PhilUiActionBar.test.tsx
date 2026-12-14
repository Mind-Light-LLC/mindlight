import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { PhilUiActionBar } from './PhilUiActionBar';
import type { PhilUiAction } from '../runtime/philEnvelope';

const gate = { activityKey: 'phil.chat', availability: 'available' as const, reasonCode: 'ok' };

const followUp = (label: string): PhilUiAction =>
  ({ type: 'seed_followup', label, prompt: label, submit: false, gate }) as PhilUiAction;

describe('PhilUiActionBar', () => {
  it('asks suggested follow-ups as chips and runs one on click', () => {
    const onExecute = vi.fn();
    render(
      <PhilUiActionBar
        uiActions={[followUp('What would change it'), followUp('Tell me if it drops')]}
        onExecute={onExecute}
      />,
    );
    const group = screen.getByRole('group', { name: 'Next steps' });
    expect(group).toBeInTheDocument();
    expect(screen.queryByText('Use this follow-up prompt.')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'What would change it' }));
    expect(onExecute).toHaveBeenCalledWith(
      expect.objectContaining({ label: 'What would change it' }),
    );
  });

  it('renders an integration action as a self-explanatory chip without a caption wall', () => {
    render(
      <PhilUiActionBar
        uiActions={[
          {
            type: 'open_integration_connect',
            label: 'Connect QuickBooks',
            provider: 'quickbooks',
            gate,
          } as PhilUiAction,
        ]}
        onExecute={() => {}}
      />,
    );
    expect(screen.getByRole('button', { name: 'Connect QuickBooks' })).toBeInTheDocument();
    expect(screen.queryByText(/Open Settings to connect it/)).toBeNull();
  });

  it('renders clean chips without repetitive captions for upload, watcher, and export actions', () => {
    const onExecute = vi.fn();
    render(
      <PhilUiActionBar
        uiActions={[
          {
            type: 'open_file_upload',
            label: 'Upload NOFO PDF',
            scope: 'grants',
            gate,
          } as PhilUiAction,
          {
            type: 'stage_standing_task',
            label: 'Watch deadlines weekly',
            prompt: 'Check grant deadlines every Monday.',
            gate,
          } as PhilUiAction,
          {
            type: 'trigger_export',
            label: 'Export org record',
            exportKind: 'org_record',
            gate,
          } as PhilUiAction,
        ]}
        onExecute={onExecute}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Upload NOFO PDF' }));
    expect(onExecute).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'open_file_upload', label: 'Upload NOFO PDF' }),
    );
    expect(screen.getByRole('button', { name: 'Watch deadlines weekly' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Export org record' })).toBeInTheDocument();
    expect(screen.queryByText(/Choose a file from your computer/)).toBeNull();
    expect(screen.queryByText(/Stage this standing watcher in Phil/)).toBeNull();
    expect(screen.queryByText(/Open Settings to export your organization record/)).toBeNull();
  });

  it('keeps a blocked follow-up as a card with its reason', () => {
    const blocked = {
      ...followUp('Draft the notes'),
      gate: { ...gate, availability: 'blocked', reasonText: 'Ask an admin to turn on letters.' },
    } as PhilUiAction;
    render(<PhilUiActionBar uiActions={[blocked]} onExecute={() => {}} />);
    expect(screen.queryByTestId('phil-follow-up-chips')).toBeNull();
    expect(screen.getByText('Ask an admin to turn on letters.')).toBeInTheDocument();
  });
});
