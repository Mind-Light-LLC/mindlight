// @vitest-environment jsdom
import { createRef } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  PhilComposerAboveBarStack,
  PhilComposerTextareaSlot,
} from './PhilComposerAutocompleteAndField';

describe('PhilComposerAutocompleteAndField', () => {
  it('renders read-only thread banner when readOnly is true and triggers Enter send on textarea', () => {
    const slash = {
      isOpen: false,
      skillGroups: [],
      selectedSkillIdx: 0,
      setSelectedSkillIdx: vi.fn(),
      selectSkill: vi.fn(),
      detectTrigger: vi.fn(),
      handleKeyDown: vi.fn(() => false),
      close: vi.fn(),
    };
    const mentions = {
      isOpen: false,
      filteredCandidates: [],
      selectedIdx: 0,
      setSelectedIdx: vi.fn(),
      selectApprover: vi.fn(),
      approvers: [],
      removeApprover: vi.fn(),
      clearApprovers: vi.fn(),
      detectTrigger: vi.fn(),
      handleKeyDown: vi.fn(() => false),
      close: vi.fn(),
    };
    const setInput = vi.fn();
    const onEnterSend = vi.fn();

    render(
      <div>
        <PhilComposerAboveBarStack
          readOnly
          composerLocked={false}
          slash={slash}
          mentions={mentions}
          askFirstQuestion={null}
          laterQuestionCount={0}
          textareaRef={createRef<HTMLTextAreaElement>()}
          onExecuteUiAction={null}
        />
        <PhilComposerTextareaSlot
          input="Draft question"
          setInput={setInput}
          readOnly={false}
          composerPlaceholder="Message Phil"
          textareaRef={createRef<HTMLTextAreaElement>()}
          slash={slash}
          mentions={mentions}
          slashTokenMatch={null}
          onEnterSend={onEnterSend}
        />
      </div>,
    );

    expect(screen.getByText(/Read-only shared thread/i)).toBeInTheDocument();
    const textarea = screen.getByLabelText('Message Phil');
    fireEvent.change(textarea, { target: { value: 'Updated draft' } });
    expect(setInput).toHaveBeenCalledWith('Updated draft');

    fireEvent.keyDown(textarea, { key: 'Enter', shiftKey: false });
    expect(onEnterSend).toHaveBeenCalledTimes(1);
  });
});
