import React from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MeetingNotesIntakePanel } from './MeetingNotesIntakePanel';

const ingestMock = vi.fn();
const syncMock = vi.fn();

vi.mock('@api', () => ({
  impactApi: {
    ingestMeetingNotes: (...args: unknown[]) => ingestMock(...args),
    syncGoogleMeetNotes: (...args: unknown[]) => syncMock(...args),
  },
}));

describe('MeetingNotesIntakePanel', () => {
  beforeEach(() => {
    ingestMock.mockReset();
    syncMock.mockReset();
  });

  it('submits pasted Granola or Wispr meeting notes into Phil context', async () => {
    ingestMock.mockResolvedValue({
      data: {
        ok: true,
        saved: {
          workspaceFileId: 'wf-123',
          title: 'Tuesday Pantry Sync',
          sourceTool: 'wispr',
          sourceLabel: 'Wispr Flow',
          decisions: ['Goal: pack 400 holiday meal boxes by December 18'],
          excerpt: 'Goal: pack 400 holiday meal boxes by December 18',
        },
      },
      error: null,
    });

    const onSaved = vi.fn();
    render(<MeetingNotesIntakePanel nonprofitId="org-food-bank" onSaved={onSaved} />);

    fireEvent.click(screen.getByRole('button', { name: 'Wispr Flow' }));
    fireEvent.change(screen.getByLabelText('Meeting title'), {
      target: { value: 'Tuesday Pantry Sync' },
    });
    fireEvent.change(screen.getByLabelText('Meeting notes content'), {
      target: { value: 'Goal: pack 400 holiday meal boxes by December 18 for Hayward families.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save to Phil context' }));

    await waitFor(() => {
      expect(ingestMock).toHaveBeenCalledWith({
        nonprofitId: 'org-food-bank',
        title: 'Tuesday Pantry Sync',
        sourceTool: 'wispr',
        content: 'Goal: pack 400 holiday meal boxes by December 18 for Hayward families.',
      });
    });

    expect(await screen.findByRole('status')).toHaveTextContent('Wispr Flow');
    expect(onSaved).toHaveBeenCalledWith(
      expect.objectContaining({
        workspaceFileId: 'wf-123',
        sourceLabel: 'Wispr Flow',
      }),
    );
  });

  it('triggers Google Meet Workspace sync on click', async () => {
    syncMock.mockResolvedValue({
      data: { ok: true, docsSynced: 2, emailsSynced: 1 },
      error: null,
    });

    render(<MeetingNotesIntakePanel nonprofitId="org-food-bank" />);
    fireEvent.click(screen.getByRole('button', { name: 'Sync Google Meet' }));

    await waitFor(() => {
      expect(syncMock).toHaveBeenCalledWith('org-food-bank');
    });
    expect(await screen.findByRole('status')).toHaveTextContent('2 docs, 1 emails');
  });
});
