import React from 'react';
import { useRef, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { PhilInputArea } from './PhilInputArea';
import type { PhilSendOptions } from '../hooks/usePhilNetwork';
import { setDraftAwaiting } from '../runtime/philAwaitingDrafts';

// The thread the composer reads its follow-ups from (empty unless a test sets it).
const threadMessages = vi.hoisted(() => ({ current: [] as unknown[] }));
vi.mock('../contexts/PhilStateContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../contexts/PhilStateContext')>()),
  usePhilMessages: () => threadMessages.current,
}));

afterEach(() => {
  threadMessages.current = [];
});

const noopSetInput = (() => {}) as Dispatch<SetStateAction<string>>;

const PROGRAM_QUESTION = {
  header: 'Program',
  question: 'Which program is this for?',
  options: [{ label: 'Youth program' }, { label: 'Adult literacy' }],
};

const minimalProps = {
  input: '',
  setInput: noopSetInput,
  attachment: null,
  setAttachment: () => {},
  isTyping: false,
  handleSend: () => {},
  fileInputRef: { current: null },
  textareaRef: { current: null },
  handleFileChange: () => {},
};

describe('PhilInputArea', () => {
  it('renders the paperclip attach button and skills/@approver placeholder without a composer orb', () => {
    render(<PhilInputArea {...minimalProps} />);
    expect(screen.queryByTestId('phil-composer-orb')).toBeNull();
    expect(
      screen.getByPlaceholderText('Message Phil. Type / for skills or @ to add an approver'),
    ).toBeTruthy();
    // Attach (paperclip) stays; the per-focus-area "+" context menu is fully removed.
    expect(screen.getByTitle('Attach a file')).toBeTruthy();
    expect(screen.queryByTestId('phil-context-plus')).toBeNull();
    expect(screen.queryByText('Context sources')).toBeNull();
  });

  it('greys the send button out with no text and fills it once there is text', () => {
    const { rerender } = render(<PhilInputArea {...minimalProps} />);
    const send = screen.getByRole('button', { name: 'Send message' }) as HTMLButtonElement;
    expect(send.disabled).toBe(true);
    rerender(<PhilInputArea {...minimalProps} input="Who gave in 2025?" />);
    expect(
      (screen.getByRole('button', { name: 'Send message' }) as HTMLButtonElement).disabled,
    ).toBe(false);
  });

  it('asks a clarify question first: numbered answers that send once and disappear', () => {
    const onExecuteUiAction = vi.fn();
    render(
      <PhilInputArea
        {...minimalProps}
        clarifyQuestions={[PROGRAM_QUESTION]}
        onExecuteUiAction={onExecuteUiAction}
      />,
    );
    expect(screen.getByPlaceholderText('Or type a different answer')).toBeInTheDocument();
    const answers = screen.getByRole('group', { name: 'Which program is this for?' });
    fireEvent.click(within(answers).getByRole('button', { name: 'Youth program' }));
    expect(onExecuteUiAction).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'seed_followup',
        prompt: 'Program: Youth program',
        submit: true,
      }),
    );
    expect(screen.queryByTestId('phil-ask-first')).toBeNull();
  });

  it('renders all questions in a batch when several are provided', () => {
    render(
      <PhilInputArea
        {...minimalProps}
        clarifyQuestions={[
          PROGRAM_QUESTION,
          {
            header: 'Restriction',
            question: 'Is this award restricted?',
            options: [{ label: 'Restricted' }, { label: 'General operating' }],
          },
        ]}
        onExecuteUiAction={vi.fn()}
      />,
    );
    expect(screen.getByRole('group', { name: 'Which program is this for?' })).toBeInTheDocument();
    expect(screen.queryByText('Is this award restricted?')).toBeNull();
  });

  it('asks nothing in a read-only thread', () => {
    render(
      <PhilInputArea
        {...minimalProps}
        readOnly
        clarifyQuestions={[PROGRAM_QUESTION]}
        onExecuteUiAction={vi.fn()}
      />,
    );
    expect(screen.queryByTestId('phil-ask-first')).toBeNull();
  });

  it('keeps the skills/@approver placeholder after at least one user message in the thread', () => {
    render(<PhilInputArea {...minimalProps} composerFollowUp />);
    expect(
      screen.getByPlaceholderText('Message Phil. Type / for skills or @ to add an approver'),
    ).toBeTruthy();
    expect(screen.queryByTestId('phil-simple-liquid-glass-bar')).toBeNull();
  });
});

/** Stateful host so the slash menu's controlled input + caret behave like production. */
function SlashHarness({ handleSend }: { handleSend: (opts?: PhilSendOptions) => void }) {
  const [input, setInput] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  return (
    <PhilInputArea
      {...minimalProps}
      input={input}
      setInput={setInput as Dispatch<SetStateAction<string>>}
      handleSend={handleSend}
      textareaRef={textareaRef}
      fileInputRef={fileInputRef}
    />
  );
}

describe('PhilInputArea /grants hard route and @approver mentions', () => {
  it('sends the grants mode route after selecting /grants, then clears it', () => {
    const handleSend = vi.fn();
    render(<SlashHarness handleSend={handleSend} />);
    const textarea = screen.getByRole('textbox', { name: 'Message Phil' }) as HTMLTextAreaElement;

    // Type "/grants" to open the menu (caret at end).
    fireEvent.change(textarea, { target: { value: '/grants', selectionStart: 7 } });
    // Scoped to the menu, and matched on the TOKEN. Both halves are load
    // bearing now: the composer renders its own gold "/grants" token overlay,
    // and inside the menu "Grants" is both a workspace header and this row's
    // label, so an unscoped query on either string finds two nodes.
    const menu = screen.getByRole('listbox', { name: 'Mind Light skills catalog' });
    fireEvent.click(within(menu).getByText('/grants'));

    // Send: the pending route must be forwarded as the authoritative mode.
    fireEvent.keyDown(textarea, { key: 'Enter' });
    expect(handleSend).toHaveBeenCalledWith({
      modeKey: 'grants',
    });

    // A subsequent plain send must NOT inherit the override (route cleared).
    handleSend.mockClear();
    fireEvent.keyDown(textarea, { key: 'Enter' });
    expect(handleSend).toHaveBeenCalledWith();
  });

  it('opens the @approver menu, attaches an approver chip, and forwards approvers on send', () => {
    const handleSend = vi.fn();
    render(<SlashHarness handleSend={handleSend} />);
    const textarea = screen.getByRole('textbox', { name: 'Message Phil' }) as HTMLTextAreaElement;

    fireEvent.change(textarea, { target: { value: '@marcus', selectionStart: 7 } });
    const menu = screen.getByRole('listbox', { name: 'Require approval from' });
    fireEvent.click(within(menu).getByText('Marcus Chen'));

    expect(screen.getByTestId('phil-composer-approver-chip-marcus')).toHaveTextContent(
      'Marcus approves',
    );
    expect(
      screen.getByPlaceholderText('Add a note for Marcus, then press Enter'),
    ).toBeInTheDocument();

    fireEvent.keyDown(textarea, { key: 'Enter' });
    expect(handleSend).toHaveBeenCalledWith({
      approvers: [{ id: 'marcus', name: 'Marcus Chen', role: 'Executive Director' }],
    });
  });

  const FOLLOW_UPS = ['Show the 12 donors', 'Compare with October'].map((label) => ({
    type: 'seed_followup' as const,
    label,
    prompt: label,
    submit: false,
    gate: {
      activityKey: 'phil.followup',
      availability: 'available' as const,
      reasonCode: 'ok',
      reasonText: '',
      upgradePath: null,
      requestAccessHint: null,
    },
  }));

  it('keeps the composer uncluttered by omitting unsolicited follow-up pills above the bar', () => {
    threadMessages.current = [{ role: 'assistant', content: 'Done.', uiActions: FOLLOW_UPS }];
    render(<PhilInputArea {...minimalProps} onExecuteUiAction={vi.fn()} />);
    expect(screen.queryByTestId('phil-follow-ups')).toBeNull();
  });

  it('lets a question Phil asked take the place of his follow-ups, and a shared thread has none', () => {
    threadMessages.current = [{ role: 'assistant', content: 'Done.', uiActions: FOLLOW_UPS }];
    const { rerender } = render(
      <PhilInputArea
        {...minimalProps}
        clarifyQuestions={[PROGRAM_QUESTION]}
        onExecuteUiAction={vi.fn()}
      />,
    );
    expect(screen.queryByTestId('phil-follow-ups')).toBeNull();
    rerender(<PhilInputArea {...minimalProps} readOnly onExecuteUiAction={vi.fn()} />);
    expect(screen.queryByTestId('phil-follow-ups')).toBeNull();
  });

  it('omits the composer orb across idle, typing, waiting, and streaming states', () => {
    const { rerender } = render(<PhilInputArea {...minimalProps} />);
    expect(screen.queryByTestId('phil-composer-orb')).toBeNull();
    rerender(<PhilInputArea {...minimalProps} input="Who gave" />);
    expect(screen.queryByTestId('phil-composer-orb')).toBeNull();
    act(() => setDraftAwaiting('composer-test-draft', true));
    expect(screen.queryByTestId('phil-composer-orb')).toBeNull();
    rerender(<PhilInputArea {...minimalProps} isTyping />);
    expect(screen.queryByTestId('phil-composer-orb')).toBeNull();
    act(() => setDraftAwaiting('composer-test-draft', false));
  });

  it('shows the pre-call Phil/Philipa voice persona chip when idle and hides it once connecting or live', () => {
    const onTogglePersona = vi.fn();
    const onLiveClick = vi.fn();
    const { rerender } = render(
      <PhilInputArea
        {...minimalProps}
        voiceComposer={{
          isListening: false,
          onMicClick: vi.fn(),
          notice: null,
          onDismissNotice: vi.fn(),
          liveVoice: {
            show: true,
            isLive: false,
            isConnecting: false,
            persona: 'phil',
            onTogglePersona,
            onLiveClick,
          },
        }}
      />,
    );

    expect(screen.getByRole('button', { name: 'Live voice with Phil' })).toBeInTheDocument();
    const chip = screen.getByRole('button', { name: 'Voice persona: Phil. Switch to Philipa' });
    expect(chip).toHaveTextContent('Phil');
    fireEvent.click(chip);
    expect(onTogglePersona).toHaveBeenCalledTimes(1);

    rerender(
      <PhilInputArea
        {...minimalProps}
        voiceComposer={{
          isListening: false,
          onMicClick: vi.fn(),
          notice: null,
          onDismissNotice: vi.fn(),
          liveVoice: {
            show: true,
            isLive: false,
            isConnecting: false,
            persona: 'philipa',
            onTogglePersona,
            onLiveClick,
          },
        }}
      />,
    );
    expect(screen.getByRole('button', { name: 'Live voice with Philipa' })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Voice persona: Philipa. Switch to Phil' }),
    ).toHaveTextContent('Philipa');

    rerender(
      <PhilInputArea
        {...minimalProps}
        voiceComposer={{
          isListening: false,
          onMicClick: vi.fn(),
          notice: null,
          onDismissNotice: vi.fn(),
          liveVoice: {
            show: true,
            isLive: true,
            isConnecting: false,
            persona: 'philipa',
            onTogglePersona,
            onLiveClick,
          },
        }}
      />,
    );
    expect(screen.queryByRole('button', { name: /Voice persona:/ })).not.toBeInTheDocument();
  });

  it('widens file input accept to Office, spreadsheet, text, PDF, and image formats and stages workspace updates on event', () => {
    const handleSend = vi.fn();
    const { container } = render(<PhilInputArea {...minimalProps} handleSend={handleSend} />);
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    expect(fileInput.getAttribute('accept')).toBe(
      '.pdf,.docx,.xlsx,.csv,.txt,.md,image/jpeg,image/png,image/webp,image/gif',
    );

    act(() => {
      window.dispatchEvent(
        new CustomEvent('mindlight:phil-stage-document', {
          detail: { workspaceFileId: 'wf-77', title: 'APCC_Bylaws.docx' },
        }),
      );
    });

    expect(handleSend).toHaveBeenCalledWith({
      promptOverride: 'Stage workspace updates from "APCC_Bylaws.docx" (workspaceFileId: wf-77).',
      sourceContext: {
        kind: 'workspace_file_stage',
        workspaceFileId: 'wf-77',
        title: 'APCC_Bylaws.docx',
      },
    });
  });

  it('opens the hidden file input when phil:open-file-upload is dispatched', () => {
    const fileInputRef = { current: null as HTMLInputElement | null };
    const { container } = render(<PhilInputArea {...minimalProps} fileInputRef={fileInputRef} />);
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    const clickSpy = vi.spyOn(fileInput, 'click');

    act(() => {
      window.dispatchEvent(
        new CustomEvent('phil:open-file-upload', {
          detail: { scope: 'grants', accept: '.pdf,.docx' },
        }),
      );
    });

    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(fileInput.accept).toBe('.pdf,.docx');
  });
});
