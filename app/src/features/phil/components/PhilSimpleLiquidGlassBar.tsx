import React from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { ArrowUp, Mic, Plus, Square } from 'lucide-react';
import { PhilComposerAttachmentThumb } from './PhilComposerAttachmentThumb';
import type { PhilApproverMention } from '../types';
import { PhilApproverChipStrip } from './composer/PhilApproverMentionMenu';
import {
  PhilComposerSlashTokenOverlay,
  PHIL_COMPOSER_TEXT_METRICS,
} from './composer/PhilComposerSlashTokenOverlay';
import type { LeadingSlashSkillToken } from './composer/usePhilSlashSkills';
import { PhilComposerPlusPopover } from './PhilComposerPlusPopover';
import { ASK_FIRST_PLACEHOLDER } from './PhilAskFirst';
import { PHIL_COMPOSER_ACCEPT } from '../hooks/philViewComposerHandlers';
import styles from './philSimpleLiquidGlassBar.module.css';

const SIMPLE_BAR_PLACEHOLDER = 'Ask Phil anything...';
/** Shown in the field while dictation is on, so the bar itself says it is recording. */
export const SIMPLE_BAR_LISTENING_PLACEHOLDER = 'Listening. Your words will appear here...';

export interface PhilSimpleLiquidGlassBarProps {
  input: string;
  setInput: Dispatch<SetStateAction<string>>;
  attachment: File | null;
  setAttachment: (value: File | null) => void;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  handleFileChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
  requestAttach: () => void;
  readOnly: boolean;
  composerLocked: boolean;
  canSend: boolean;
  isMultiLine: boolean;
  /** Phil asked a question above the bar, so the bar invites a different answer. */
  askFirstActive?: boolean;
  sendAccent: string;
  latestApproverFirst: string | null;
  approvers: readonly PhilApproverMention[];
  onRemoveApprover: (id: string) => void;
  slashTokenMatch: LeadingSlashSkillToken | null;
  onDetectSlash: (value: string, caret: number) => void;
  onDetectMention: (value: string, caret: number) => void;
  onSlashKeyDown: (event: React.KeyboardEvent<HTMLTextAreaElement>) => boolean;
  onMentionKeyDown: (event: React.KeyboardEvent<HTMLTextAreaElement>) => boolean;
  onSend: () => void;
  voiceMic?: {
    isListening: boolean;
    onMicClick: () => void;
  };
}

/**
 * Simplified Apple Liquid Glass Phil chat bar:
 *   `[ + ]  Ask Phil anything...  [ Mic ] [ Send ]`
 *
 * 2026-12-01: voice and send are two buttons. The bar used to show one disc that
 * was the mic while the field was empty and turned into Send once you typed, so
 * dictating into a half-written message meant clearing it first, and the mic
 * vanished mid-sentence. Both now stay put. While dictation is on, the mic fills
 * with the accent and pulses, the bar picks up an accent ring, and the field says
 * it is listening, so it is obvious the person is recording.
 *
 * Dark-gated behind `phil.liquid_glass_simple_bar` (`D-2026-10-06a`).
 */
export function PhilSimpleLiquidGlassBar({
  input,
  setInput,
  attachment,
  setAttachment,
  fileInputRef,
  textareaRef,
  handleFileChange,
  requestAttach,
  readOnly,
  composerLocked,
  canSend,
  isMultiLine,
  askFirstActive = false,
  sendAccent,
  latestApproverFirst,
  approvers,
  onRemoveApprover,
  slashTokenMatch,
  onDetectSlash,
  onDetectMention,
  onSlashKeyDown,
  onMentionKeyDown,
  onSend,
  voiceMic,
}: PhilSimpleLiquidGlassBarProps) {
  const [plusOpen, setPlusOpen] = React.useState(false);

  const listening = Boolean(voiceMic?.isListening);
  const placeholder = listening
    ? SIMPLE_BAR_LISTENING_PLACEHOLDER
    : latestApproverFirst
      ? `Add a note for ${latestApproverFirst}, then press Enter`
      : askFirstActive
        ? ASK_FIRST_PLACEHOLDER
        : SIMPLE_BAR_PLACEHOLDER;

  const showMic = Boolean(voiceMic && !readOnly);

  const seedPrompt = (prefix: string, triggerMention: boolean) => {
    const nextValue = input.trim().length > 0 ? `${input.trimEnd()} ${prefix}` : prefix;
    setInput(nextValue);
    if (triggerMention) {
      onDetectMention(nextValue, nextValue.length);
    } else {
      onDetectSlash(nextValue, nextValue.length);
    }
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(nextValue.length, nextValue.length);
      }
    });
  };

  return (
    <div
      data-testid="phil-simple-liquid-glass-bar"
      className={[
        styles.bar,
        isMultiLine ? styles.barMultiLine : '',
        readOnly ? styles.barReadOnly : '',
        listening ? styles.barListening : '',
      ]
        .filter(Boolean)
        .join(' ')}
      data-listening={listening ? 'true' : 'false'}
    >
      <input
        type="file"
        ref={fileInputRef}
        accept={PHIL_COMPOSER_ACCEPT}
        onChange={handleFileChange}
        style={{ display: 'none' }}
      />

      <div className={styles.plusAnchor}>
        <button
          type="button"
          data-testid="phil-simple-plus-button"
          className={`${styles.plusButton} ${plusOpen ? styles.plusButtonOpen : ''}`}
          aria-label="Open actions"
          aria-haspopup="menu"
          aria-expanded={plusOpen}
          disabled={readOnly}
          onClick={() => setPlusOpen((prev) => !prev)}
        >
          <Plus size={18} strokeWidth={2.2} aria-hidden />
        </button>

        {plusOpen ? (
          <PhilComposerPlusPopover
            onClose={() => setPlusOpen(false)}
            onUploadFile={requestAttach}
            onConnectTool={() => seedPrompt('Connect me to ', false)}
            onRouteForApproval={() => seedPrompt('@', true)}
          />
        ) : null}
      </div>

      <div className={styles.inputWell}>
        {attachment ? (
          <PhilComposerAttachmentThumb file={attachment} onRemove={() => setAttachment(null)} />
        ) : null}

        <PhilApproverChipStrip approvers={approvers} onRemove={onRemoveApprover} />

        <div className={styles.textareaWrap}>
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
              onDetectSlash(nextValue, caret);
              onDetectMention(nextValue, caret);
            }}
            onKeyDown={(e) => {
              if (onSlashKeyDown(e)) return;
              if (onMentionKeyDown(e)) return;
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                onSend();
              }
            }}
            placeholder={placeholder}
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
      </div>

      {showMic && voiceMic ? (
        <button
          type="button"
          data-testid="phil-simple-mic-button"
          aria-label={listening ? 'Stop voice input' : 'Voice input'}
          title={listening ? 'Stop voice input' : 'Speak instead of typing'}
          aria-pressed={listening}
          disabled={composerLocked && !listening}
          onClick={voiceMic.onMicClick}
          className={[
            styles.actionDisc,
            styles.actionDiscMic,
            listening ? styles.actionDiscMicListening : '',
          ]
            .filter(Boolean)
            .join(' ')}
        >
          {listening ? (
            <Square size={13} strokeWidth={2.4} fill="currentColor" aria-hidden />
          ) : (
            <Mic size={17} strokeWidth={2.1} aria-hidden />
          )}
        </button>
      ) : null}

      <button
        type="button"
        data-testid="phil-simple-send-button"
        aria-label="Send message"
        title="Send"
        className={`${styles.actionDisc} ${canSend ? styles.actionDiscSendReady : ''}`}
        onClick={onSend}
        disabled={!canSend}
        style={{ '--phil-send-accent': sendAccent } as React.CSSProperties}
      >
        <ArrowUp size={16} strokeWidth={2.6} aria-hidden />
      </button>
    </div>
  );
}
