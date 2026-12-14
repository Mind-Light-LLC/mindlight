import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PhilProgramDraftAction } from './PhilProgramDraftAction';
import type { ProgramDesignDraft } from '../utils/parseProgramDesignFromChat';
import type { AssistantActionResult } from '@api';

const draft: ProgramDesignDraft = {
  name: 'Bright Futures Youth Mentoring',
  category: 'Youth Services',
  location: 'East Austin, TX',
  frequency: 'Weekly',
  description: 'Pairs students with mentors.',
  status: 'draft',
  idempotencyKey: 'phil-chat-program-design:id:msg-123',
  payload: {
    name: 'Bright Futures Youth Mentoring',
    status: 'draft',
    idempotencyKey: 'phil-chat-program-design:id:msg-123',
    programSpec: { programSpecVersion: 1, name: 'Bright Futures Youth Mentoring' },
  },
};

const ok: AssistantActionResult = { success: true, data: { id: 'p1' }, message: 'created' };

function renderRow(
  onCreate = vi.fn<(d: ProgramDesignDraft) => Promise<AssistantActionResult>>(async () => ok),
  allowCreate = true,
) {
  render(<PhilProgramDraftAction draft={draft} allowCreate={allowCreate} onCreate={onCreate} />);
  return { onCreate };
}

describe('PhilProgramDraftAction', () => {
  it('executes nothing on render; creates only on the explicit click, then links to Programs', async () => {
    const { onCreate } = renderRow();
    expect(onCreate).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('phil-program-draft-generate'));
    await waitFor(() => expect(onCreate).toHaveBeenCalledTimes(1));
    expect(onCreate).toHaveBeenCalledWith(draft);
    await waitFor(() =>
      expect(screen.getByTestId('phil-program-draft-action')).toHaveTextContent(
        'Draft program created',
      ),
    );
    expect(screen.getByTestId('phil-program-draft-open-programs')).toBeInTheDocument();
  });

  it('dispatches the programs navigate event from "Open Programs"', async () => {
    const events: Array<Record<string, unknown>> = [];
    const listener = (e: Event) => {
      events.push((e as CustomEvent).detail as Record<string, unknown>);
    };
    window.addEventListener('phil-ui-action', listener);
    try {
      renderRow();
      fireEvent.click(screen.getByTestId('phil-program-draft-generate'));
      await waitFor(() =>
        expect(screen.getByTestId('phil-program-draft-open-programs')).toBeInTheDocument(),
      );
      fireEvent.click(screen.getByTestId('phil-program-draft-open-programs'));
      expect(events).toHaveLength(1);
      const action = events[0].action as Record<string, unknown>;
      expect(action.type).toBe('navigate_mode');
      expect(action.modeKey).toBe('programs');
    } finally {
      window.removeEventListener('phil-ui-action', listener);
    }
  });

  it('surfaces a blocked/failed reason honestly and allows retry', async () => {
    const onCreate = vi
      .fn<(d: ProgramDesignDraft) => Promise<AssistantActionResult>>()
      .mockResolvedValue({
        success: false,
        data: null,
        message: 'Could not create program: capability gate blocked this write.',
      });
    renderRow(onCreate);
    fireEvent.click(screen.getByTestId('phil-program-draft-generate'));
    await waitFor(() =>
      expect(screen.getByTestId('phil-program-draft-error')).toHaveTextContent(
        'capability gate blocked this write',
      ),
    );
    // Retry stays available for a plain failure.
    expect(screen.getByTestId('phil-program-draft-generate')).toHaveTextContent('Try again');
  });

  it('offers Open Programs instead of retry when the draft already exists', async () => {
    const onCreate = vi
      .fn<(d: ProgramDesignDraft) => Promise<AssistantActionResult>>()
      .mockResolvedValue({
        success: false,
        data: null,
        message:
          'A program tied to this Phil draft already exists. Open Programs to edit it instead of creating again.',
      });
    renderRow(onCreate);
    fireEvent.click(screen.getByTestId('phil-program-draft-generate'));
    await waitFor(() =>
      expect(screen.getByTestId('phil-program-draft-error')).toHaveTextContent('already exists'),
    );
    expect(screen.queryByTestId('phil-program-draft-generate')).not.toBeInTheDocument();
    expect(screen.getByTestId('phil-program-draft-open-programs')).toBeInTheDocument();
  });

  it('disables the button in read-only threads and never calls the executor', () => {
    const { onCreate } = renderRow(undefined, false);
    const button = screen.getByTestId('phil-program-draft-generate');
    expect(button).toBeDisabled();
    fireEvent.click(button);
    expect(onCreate).not.toHaveBeenCalled();
  });
});
