import React from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { ArrowUp, Paperclip } from 'lucide-react';
import { usePhilMainColumnMaxPx } from '@contexts/DashboardChromePrefsContext';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { usePhilHostWorkspace } from '../contexts/PhilHostWorkspaceContext';
import { accentForTab } from '../shell/navigation';
import type { PhilCanvasEntity } from '../types';
import { PhilComposerTopRow } from './PhilComposerTopRow';
import {
  PhilComposerVoiceButtons,
  type PhilVoiceComposerConfig,
} from './PhilComposerVoiceAffordance';
import { PhilComposerAttachmentThumb } from './PhilComposerAttachmentThumb';
import { usePhilComposerTextareaAutosize } from '../hooks/usePhilComposerTextareaAutosize';
import { PhilCampaignComposerGuidanceBanner } from './PhilCampaignComposerGuidanceBanner';
import {
  usePhilSlashSkills,
  matchLeadingSlashSkillToken,
  type PhilSlashRoute,
} from './composer/usePhilSlashSkills';
import { usePhilApproverMentions } from './composer/PhilApproverMentionMenu';
import {
  PhilComposerAboveBarStack,
  PhilComposerTextareaSlot,
} from './composer/PhilComposerAutocompleteAndField';
import { ensureOrgSlashSkillsLoaded } from '../runtime/philOrgSkillsCatalog';
import type { PhilSendOptions } from '../hooks/usePhilNetwork';
import { ASK_FIRST_PLACEHOLDER } from './PhilAskFirst';
import { PhilComposerOrb } from './PhilComposerOrb';
import { PhilSimpleLiquidGlassBar } from './PhilSimpleLiquidGlassBar';
import {
  PHIL_COMPOSER_ACCEPT,
  dispatchComposerSendWithRoute,
  usePhilComposerOpenFileUploadBridge,
  usePhilComposerStageDocumentBridge,
} from '../hooks/philViewComposerHandlers';
import styles from './philComposer.module.css';
import type { PhilClarifyQuestion } from '@/types/philEnvelope';
import type { PhilUiAction } from '../runtime/philEnvelope';

const OUTER_WRAP_STYLE: React.CSSProperties = {
  padding: '0.4rem 1rem 0.9rem',
  background: 'transparent',
  flexShrink: 0,
  width: '100%',
};

const PHIL_COMPOSER_PLACEHOLDER_DEFAULT = 'Message Phil. Type / for skills or @ to add an approver';

type PhilInputAreaProps = {
  input: string;
  setInput: Dispatch<SetStateAction<string>>;
  attachment: File | null;
  setAttachment: (value: File | null) => void;
  isTyping: boolean;
  handleSend: (opts?: PhilSendOptions) => void;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  handleFileChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
  /** Host handler for "attach a file" intent (e.g. a computer-or-storage picker); falls back to the OS dialog. */
  onRequestAttach?: () => void;
  isQueueProcessing?: boolean;
  queueLength?: number;
  activeSelections?: PhilCanvasEntity[];
  readOnly?: boolean;
  heroMode?: boolean;
  nonprofitId?: string;
  activePhilModeKey?: string | null;
  lastUserMessageText?: string | null;
  /** After first user message in thread, composer hint switches to follow-up copy. */
  composerFollowUp?: boolean;
  /** Slim campaign intake hint above the input pill when fundraising context is active. */
  campaignComposerGuidance?: boolean;
  /** Dashboard voice row: mic + optional tier/browser notice. Omit outside workspace shell. */
  voiceComposer?: PhilVoiceComposerConfig;
  /** Active clarifying questions from Phil's latest turn; the first is asked above the composer. */
  clarifyQuestions?: PhilClarifyQuestion[] | null;
  /** Sends an ask-first answer through the same seed_followup path as the thread. */
  onExecuteUiAction?: ((action: PhilUiAction) => void | Promise<void>) | null;
  /** Optional explicit override for the dark-gated 3-element Apple Liquid Glass bar. */
  simpleLiquidGlassBar?: boolean;
};

export const PhilInputArea = ({
  input,
  setInput,
  attachment,
  setAttachment,
  isTyping,
  handleSend,
  fileInputRef,
  textareaRef,
  handleFileChange,
  onRequestAttach,
  isQueueProcessing = false,
  queueLength: _queueLength = 0,
  activeSelections = [],
  readOnly = false,
  nonprofitId = undefined,
  activePhilModeKey = null,
  lastUserMessageText = null,
  composerFollowUp: _composerFollowUp = false,
  campaignComposerGuidance = false,
  voiceComposer = undefined,
  clarifyQuestions = null,
  onExecuteUiAction = null,
  simpleLiquidGlassBar = undefined,
}: PhilInputAreaProps) => {
  const philMainColumnMaxPx = usePhilMainColumnMaxPx();
  const workspace = useWorkspace() as { philLiquidGlassSimpleBar?: boolean };
  const useSimpleBar = simpleLiquidGlassBar ?? workspace.philLiquidGlassSimpleBar === true;
  const host = usePhilHostWorkspace();
  const sendAccent = host?.modeKey ? accentForTab(host.modeKey) : 'var(--ml-color-accent-gold)';
  const askFirstQuestion =
    !readOnly && Array.isArray(clarifyQuestions) && clarifyQuestions.length > 0
      ? clarifyQuestions[0]
      : null;
  const laterQuestionCount = askFirstQuestion && clarifyQuestions ? clarifyQuestions.length - 1 : 0;
  const philWorking = isTyping || isQueueProcessing;
  const composerLocked = readOnly || philWorking;
  const mentions = usePhilApproverMentions(input, setInput, textareaRef);
  const canSend =
    !composerLocked && !!(input?.trim() || attachment || mentions.approvers.length > 0);
  const requestAttach = onRequestAttach ?? (() => fileInputRef.current?.click());
  const latestApproverFirst =
    mentions.approvers.length > 0
      ? mentions.approvers[mentions.approvers.length - 1].name.split(' ')[0]
      : null;
  const composerPlaceholder = latestApproverFirst
    ? `Add a note for ${latestApproverFirst}, then press Enter`
    : askFirstQuestion
      ? ASK_FIRST_PLACEHOLDER
      : PHIL_COMPOSER_PLACEHOLDER_DEFAULT;

  const { isMultiLine } = usePhilComposerTextareaAutosize(
    textareaRef,
    input,
    attachment ? `${attachment.name}-${attachment.size}-${attachment.lastModified}` : null,
  );

  const pendingSlashRouteRef = React.useRef<PhilSlashRoute | null>(null);
  const slash = usePhilSlashSkills(input, setInput, textareaRef, (route) => {
    pendingSlashRouteRef.current = route;
  });

  React.useEffect(() => {
    if (nonprofitId) void ensureOrgSlashSkillsLoaded(nonprofitId);
  }, [nonprofitId]);

  usePhilComposerStageDocumentBridge({
    composerLocked,
    readOnly,
    handleSend,
    setInput,
    textareaRef,
  });
  usePhilComposerOpenFileUploadBridge({
    readOnly,
    fileInputRef,
    requestAttach,
  });
  const slashTokenMatch = matchLeadingSlashSkillToken(input);
  const sendWithPendingRoute = () =>
    dispatchComposerSendWithRoute(
      pendingSlashRouteRef,
      mentions.approvers,
      mentions.clearApprovers,
      handleSend,
    );

  return (
    <div style={OUTER_WRAP_STYLE}>
      <div
        style={{
          maxWidth: philMainColumnMaxPx,
          margin: '0 auto',
          width: '100%',
          position: 'relative',
        }}
      >
        <PhilComposerTopRow
          readOnly={readOnly}
          activePhilModeKey={activePhilModeKey}
          lastUserMessageText={lastUserMessageText}
          input={input}
          activeSelections={activeSelections}
        />

        {campaignComposerGuidance ? <PhilCampaignComposerGuidanceBanner /> : null}

        <PhilComposerAboveBarStack
          readOnly={readOnly}
          composerLocked={composerLocked}
          voiceComposer={voiceComposer}
          slash={slash}
          mentions={mentions}
          askFirstQuestion={askFirstQuestion}
          laterQuestionCount={laterQuestionCount}
          textareaRef={textareaRef}
          onExecuteUiAction={onExecuteUiAction}
        />

        {useSimpleBar ? (
          <PhilSimpleLiquidGlassBar
            input={input}
            setInput={setInput}
            attachment={attachment}
            setAttachment={setAttachment}
            fileInputRef={fileInputRef}
            textareaRef={textareaRef}
            handleFileChange={handleFileChange}
            requestAttach={requestAttach}
            readOnly={readOnly}
            composerLocked={composerLocked}
            canSend={canSend}
            isMultiLine={isMultiLine}
            askFirstActive={Boolean(askFirstQuestion)}
            sendAccent={sendAccent}
            latestApproverFirst={latestApproverFirst}
            approvers={mentions.approvers}
            onRemoveApprover={mentions.removeApprover}
            slashTokenMatch={slashTokenMatch}
            onDetectSlash={slash.detectTrigger}
            onDetectMention={mentions.detectTrigger}
            onSlashKeyDown={slash.handleKeyDown}
            onMentionKeyDown={mentions.handleKeyDown}
            onSend={sendWithPendingRoute}
            voiceMic={
              voiceComposer
                ? { isListening: voiceComposer.isListening, onMicClick: voiceComposer.onMicClick }
                : undefined
            }
          />
        ) : (
          <div
            className={[
              styles.field,
              isMultiLine ? styles.fieldMultiLine : '',
              readOnly ? styles.fieldReadOnly : '',
            ]
              .filter(Boolean)
              .join(' ')}
          >
            <PhilComposerOrb input={input} working={philWorking} />
            <input
              type="file"
              ref={fileInputRef}
              accept={PHIL_COMPOSER_ACCEPT}
              onChange={handleFileChange}
              style={{ display: 'none' }}
            />
            <button
              type="button"
              className={styles.iconButton}
              onClick={requestAttach}
              disabled={readOnly}
              title="Attach a file"
              aria-label="Attach a file"
            >
              <Paperclip size={17} aria-hidden />
            </button>

            <PhilComposerVoiceButtons
              readOnly={readOnly}
              composerLocked={composerLocked}
              voiceComposer={voiceComposer}
            />
            {attachment ? (
              <PhilComposerAttachmentThumb file={attachment} onRemove={() => setAttachment(null)} />
            ) : null}
            <PhilComposerTextareaSlot
              input={input}
              setInput={setInput}
              readOnly={readOnly}
              composerPlaceholder={composerPlaceholder}
              textareaRef={textareaRef}
              slash={slash}
              mentions={mentions}
              slashTokenMatch={slashTokenMatch}
              onEnterSend={sendWithPendingRoute}
            />
            <button
              type="button"
              aria-label="Send message"
              className={`${styles.send} ${canSend ? styles.sendReady : ''}`}
              onClick={sendWithPendingRoute}
              disabled={!canSend}
              style={{ '--phil-send-accent': sendAccent } as React.CSSProperties}
            >
              <ArrowUp size={16} strokeWidth={2.6} aria-hidden />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
