import React, { useRef, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { PhilInputArea } from './PhilInputArea';
import type { PhilSendOptions } from '../hooks/usePhilNetwork';

function SimpleBarHarness({
  handleSend = () => {},
  onRequestAttach,
  onMicClick,
  isListening = false,
  clarifyQuestions = null,
}: {
  handleSend?: (opts?: PhilSendOptions) => void;
  onRequestAttach?: () => void;
  onMicClick?: () => void;
  isListening?: boolean;
  clarifyQuestions?: Parameters<typeof PhilInputArea>[0]['clarifyQuestions'];
}) {
  const [input, setInput] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  return (
    <PhilInputArea
      input={input}
      setInput={setInput as Dispatch<SetStateAction<string>>}
      attachment={null}
      setAttachment={() => {}}
      isTyping={false}
      handleSend={handleSend}
      fileInputRef={fileInputRef}
      textareaRef={textareaRef}
      handleFileChange={() => {}}
      onRequestAttach={onRequestAttach}
      simpleLiquidGlassBar
      clarifyQuestions={clarifyQuestions}
      onExecuteUiAction={() => {}}
      voiceComposer={
        onMicClick
          ? {
              isListening,
              onMicClick,
              notice: null,
              onDismissNotice: () => {},
            }
          : undefined
      }
    />
  );
}

describe('PhilSimpleLiquidGlassBar (dark-gated 3-element Apple Liquid Glass bar)', () => {
  it('keeps Mic and Send as two separate buttons, before and after typing', () => {
    const onMicClick = vi.fn();
    const handleSend = vi.fn();
    render(<SimpleBarHarness onMicClick={onMicClick} handleSend={handleSend} />);

    expect(screen.getByTestId('phil-simple-liquid-glass-bar')).toBeInTheDocument();
    expect(screen.queryByTestId('phil-composer-orb')).toBeNull();
    expect(screen.getByPlaceholderText('Ask Phil anything...')).toBeInTheDocument();

    // Idle: both buttons render; Send waits for text.
    const micBtn = screen.getByTestId('phil-simple-mic-button');
    expect(micBtn).toHaveAttribute('aria-pressed', 'false');
    expect((screen.getByTestId('phil-simple-send-button') as HTMLButtonElement).disabled).toBe(
      true,
    );
    fireEvent.click(micBtn);
    expect(onMicClick).toHaveBeenCalledTimes(1);

    // Typing enables Send and leaves the mic in place for dictating more.
    const textarea = screen.getByRole('textbox', { name: 'Message Phil' });
    fireEvent.change(textarea, { target: { value: 'can you connect me to submittable' } });
    expect(screen.getByTestId('phil-simple-mic-button')).toBeInTheDocument();

    const sendBtn = screen.getByTestId('phil-simple-send-button') as HTMLButtonElement;
    expect(sendBtn.disabled).toBe(false);
    fireEvent.click(sendBtn);
    expect(handleSend).toHaveBeenCalledTimes(1);
  });

  it('shows a recording state on the mic, the bar, and the field while listening', () => {
    render(<SimpleBarHarness onMicClick={() => {}} isListening />);

    const micBtn = screen.getByTestId('phil-simple-mic-button');
    expect(micBtn).toHaveAttribute('aria-pressed', 'true');
    expect(micBtn).toHaveAccessibleName('Stop voice input');
    expect(micBtn.className).toMatch(/actionDiscMicListening/);
    expect(screen.getByTestId('phil-simple-liquid-glass-bar')).toHaveAttribute(
      'data-listening',
      'true',
    );
    expect(
      screen.getByPlaceholderText('Listening. Your words will appear here...'),
    ).toBeInTheDocument();
  });

  it('opens the 3-row [+] popover for Upload, Connect a tool, and Route for approval', () => {
    const onRequestAttach = vi.fn();
    render(<SimpleBarHarness onRequestAttach={onRequestAttach} />);

    const plusBtn = screen.getByTestId('phil-simple-plus-button');
    expect(plusBtn).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(plusBtn);
    expect(plusBtn).toHaveAttribute('aria-expanded', 'true');

    const menu = screen.getByTestId('phil-composer-plus-popover');
    expect(within(menu).getByText('Upload file or CSV')).toBeInTheDocument();
    expect(within(menu).getByText('Connect a tool')).toBeInTheDocument();
    expect(within(menu).getByText('Route for approval')).toBeInTheDocument();

    // 1. Upload file or CSV triggers attach handler and closes menu.
    fireEvent.click(within(menu).getByText('Upload file or CSV'));
    expect(onRequestAttach).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('phil-composer-plus-popover')).toBeNull();

    // 2. Connect a tool seeds prompt text so the user can name their platform.
    fireEvent.click(plusBtn);
    fireEvent.click(
      within(screen.getByTestId('phil-composer-plus-popover')).getByText('Connect a tool'),
    );
    const textarea = screen.getByRole('textbox', { name: 'Message Phil' }) as HTMLTextAreaElement;
    expect(textarea.value).toBe('Connect me to ');

    // 3. Route for approval opens the @approver mention menu cleanly.
    fireEvent.change(textarea, { target: { value: '' } });
    fireEvent.click(plusBtn);
    fireEvent.click(
      within(screen.getByTestId('phil-composer-plus-popover')).getByText('Route for approval'),
    );
    expect(screen.getByRole('listbox', { name: 'Require approval from' })).toBeInTheDocument();
  });

  it('asks the first of 2+ grounded questions above the bar and invites a different answer', () => {
    render(
      <SimpleBarHarness
        clarifyQuestions={[
          {
            header: 'Program',
            question: 'Which program gets the $85,000 award?',
            options: [{ label: 'Youth Mentorship' }, { label: 'Coastal Resilience' }],
          },
          {
            header: 'Restriction',
            question: 'Is this award restricted or unrestricted?',
            options: [{ label: 'Program-restricted' }, { label: 'General operating' }],
          },
        ]}
      />,
    );

    expect(screen.queryByText(/Question 1 of/)).toBeNull();
    expect(
      screen.getByRole('group', { name: 'Which program gets the $85,000 award?' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('Is this award restricted or unrestricted?')).toBeNull();
    expect(screen.getByPlaceholderText('Or type a different answer')).toBeInTheDocument();
  });

  it('accepts multi-format Office, spreadsheet, text, PDF, and image attachments on its hidden file input', () => {
    const { container } = render(<SimpleBarHarness />);
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    expect(fileInput.getAttribute('accept')).toBe(
      '.pdf,.docx,.xlsx,.csv,.txt,.md,image/jpeg,image/png,image/webp,image/gif',
    );
  });
});
