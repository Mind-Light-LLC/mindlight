import React, { type Dispatch, type SetStateAction } from 'react';
import { AnimatePresence } from 'framer-motion';
import type { PhilClarifyQuestion } from '@/types/philEnvelope';
import type { PhilUiAction } from '../../runtime/philEnvelope';
import type { PhilAskFirstQuestion } from '../PhilAskFirst';
import { PhilComposerPrompts } from '../PhilFollowUpChips';
import {
  PhilComposerVoiceBanners,
  type PhilVoiceComposerConfig,
} from '../PhilComposerVoiceAffordance';
import styles from '../philComposer.module.css';
import {
  PhilApproverChipStrip,
  PhilApproverMentionMenu,
  type usePhilApproverMentions,
} from './PhilApproverMentionMenu';
import {
  PHIL_COMPOSER_TEXT_METRICS,
  PhilComposerSlashTokenOverlay,
} from './PhilComposerSlashTokenOverlay';
import { PhilSlashSkillMenu } from './PhilSlashSkillMenu';
import type { matchLeadingSlashSkillToken, usePhilSlashSkills } from './usePhilSlashSkills';

type SlashController = ReturnType<typeof usePhilSlashSkills>;
type MentionController = ReturnType<typeof usePhilApproverMentions>;
type SlashTokenMatch = ReturnType<typeof matchLeadingSlashSkillToken>;

export function PhilComposerAboveBarStack({
  readOnly,
  composerLocked,
  voiceComposer,
  slash,
  mentions,
  askFirstQuestion,
  clarifyQuestions = null,
  domainRoom = null,
  laterQuestionCount = 0,
  textareaRef,
  onExecuteUiAction,
}: {
  readOnly: boolean;
  composerLocked: boolean;
  voiceComposer?: PhilVoiceComposerConfig;
  slash: SlashController;
  mentions: MentionController;
  askFirstQuestion?: PhilClarifyQuestion | null;
  clarifyQuestions?: ReadonlyArray<PhilAskFirstQuestion> | null;
  domainRoom?: string | null;
  laterQuestionCount?: number;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  onExecuteUiAction: ((action: PhilUiAction) => void | Promise<void>) | null;
}) {
  return (
    <>
      {readOnly ? (
        <div
          style={{
            textAlign: 'center',
            fontSize: '0.78rem',
            fontWeight: 600,
            color: 'var(--ml-color-text-muted, #4B5563)',
            padding: '0.65rem 0.5rem',
          }}
        >
          Read-only shared thread. Start a new chat to continue the work with Phil.
        </div>
      ) : null}

      <PhilComposerVoiceBanners voiceComposer={voiceComposer} />

      <AnimatePresence>
        {slash.isOpen && (
          <PhilSlashSkillMenu
            groups={slash.skillGroups}
            selectedIdx={slash.selectedSkillIdx}
            onHover={slash.setSelectedSkillIdx}
            onSelect={slash.selectSkill}
          />
        )}
        {!slash.isOpen && mentions.isOpen && (
          <PhilApproverMentionMenu
            candidates={mentions.filteredCandidates}
            selectedIdx={mentions.selectedIdx}
            onHover={mentions.setSelectedIdx}
            onSelect={mentions.selectApprover}
          />
        )}
      </AnimatePresence>

      <PhilComposerPrompts
        questions={clarifyQuestions}
        question={askFirstQuestion}
        laterCount={laterQuestionCount}
        domainRoom={domainRoom}
        readOnly={readOnly}
        disabled={composerLocked}
        composerRef={textareaRef}
        onExecuteUiAction={onExecuteUiAction}
      />
    </>
  );
}

export function PhilComposerTextareaSlot({
  input,
  setInput,
  readOnly,
  composerPlaceholder,
  textareaRef,
  slash,
  mentions,
  slashTokenMatch,
  onEnterSend,
}: {
  input: string;
  setInput: Dispatch<SetStateAction<string>>;
  readOnly: boolean;
  composerPlaceholder: string;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  slash: SlashController;
  mentions: MentionController;
  slashTokenMatch: SlashTokenMatch;
  onEnterSend: () => void;
}) {
  return (
    <>
      <PhilApproverChipStrip approvers={mentions.approvers} onRemove={mentions.removeApprover} />
      <div
        style={{
          flex: 1,
          minWidth: 0,
          display: 'flex',
          alignItems: 'center',
          alignSelf: 'stretch',
          position: 'relative',
        }}
      >
        {slashTokenMatch ? (
          <PhilComposerSlashTokenOverlay input={input} tokenMatch={slashTokenMatch} />
        ) : null}
        <textarea
          ref={textareaRef}
          value={input}
          readOnly={readOnly}
          rows={1}
          onChange={(e) => {
            const nextValue = e.target.value;
            const caret = e.target.selectionStart || 0;
            setInput(nextValue);
            slash.detectTrigger(nextValue, caret);
            mentions.detectTrigger(nextValue, caret);
          }}
          onKeyDown={(e) => {
            if (slash.handleKeyDown(e)) return;
            if (mentions.handleKeyDown(e)) return;
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              onEnterSend();
            }
          }}
          placeholder={composerPlaceholder}
          aria-label="Message Phil"
          className={styles.textarea}
          style={{
            ...PHIL_COMPOSER_TEXT_METRICS,
            width: '100%',
            background: 'transparent',
            border: 'none',
            color: slashTokenMatch ? 'transparent' : 'var(--ml-color-text-primary, #171717)',
            caretColor: 'var(--ml-color-text-primary, #171717)',
            outline: 'none',
            resize: 'none',
            verticalAlign: 'middle',
            minHeight: '22px',
            overflow: 'hidden',
            scrollbarWidth: 'none',
            position: 'relative',
            zIndex: 1,
          }}
        />
      </div>
    </>
  );
}
