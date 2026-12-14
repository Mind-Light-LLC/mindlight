import React, { useMemo } from 'react';
import {
  ArrowUpRight,
  CornerDownRight,
  Download,
  FilePlus2,
  Plug,
  Send,
  Sparkles,
  Upload,
  UserPlus,
  type LucideIcon,
} from 'lucide-react';
import type { PhilClarifyQuestion } from '@/types/philEnvelope';
import { usePhilHostWorkspace } from '../contexts/PhilHostWorkspaceContext';
import { usePhilMessages } from '../contexts/PhilStateContext';
import type { PhilUiAction } from '../runtime/philEnvelope';
import { PhilAskFirst, type PhilAskFirstQuestion } from './PhilAskFirst';
import { normalizeCreationDraft } from './philAskFirstDraft';
import styles from './philComposer.module.css';

/** Any executable workspace or follow-up action docked above Phil's composer. */
export type PhilFollowUpAction = PhilUiAction;

/** Up to three actions dock cleanly above the composer. */
export const PHIL_MAX_FOLLOW_UPS = 3;

const DOCKED_ACTION_TYPES = new Set<PhilUiAction['type']>([
  'open_file_upload',
  'open_integration_connect',
  'navigate_mode',
  'open_creation_flow',
  'open_team_invite',
  'stage_standing_task',
  'trigger_export',
  'seed_followup',
  'handoff_to_operator',
]);

const DOCK_CHIP_ICON: Record<PhilUiAction['type'], LucideIcon> = {
  open_file_upload: Upload,
  open_integration_connect: Plug,
  stage_standing_task: Sparkles,
  open_creation_flow: FilePlus2,
  trigger_export: Download,
  open_team_invite: UserPlus,
  navigate_mode: ArrowUpRight,
  seed_followup: CornerDownRight,
  handoff_to_operator: Send,
};

const CHIP_INNER_STYLE: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '6px',
};

const CHIP_ICON_STYLE: React.CSSProperties = {
  flexShrink: 0,
  opacity: 0.72,
};

function isAvailableFollowUp(action: unknown): action is PhilFollowUpAction {
  if (!action || typeof action !== 'object') return false;
  const candidate = action as Partial<PhilFollowUpAction> & { prompt?: unknown };
  if (typeof candidate.type !== 'string' || !DOCKED_ACTION_TYPES.has(candidate.type)) return false;
  if (candidate.gate?.availability === 'blocked') return false;
  if (typeof candidate.label !== 'string' || candidate.label.trim().length === 0) return false;
  if (
    (candidate.type === 'seed_followup' ||
      candidate.type === 'stage_standing_task' ||
      candidate.type === 'handoff_to_operator') &&
    typeof candidate.prompt !== 'string'
  ) {
    return false;
  }
  return true;
}

/** True for an available action docked above the composer, so the thread omits duplicates. */
export function isDockedFollowUp(action: PhilUiAction): boolean {
  return isAvailableFollowUp(action);
}

/**
 * Up to three available workspace or follow-up actions from the latest answer.
 * Empty while that answer is still streaming, or once the user has sent another turn.
 */
export function dockedFollowUps(messages: ReadonlyArray<unknown>): PhilFollowUpAction[] {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const msg = messages[i] as { role?: unknown; uiActions?: unknown; streamingJobId?: unknown };
    if (!msg || typeof msg !== 'object') continue;
    if (msg.role === 'user') return [];
    if (msg.role !== 'assistant') continue;
    if (typeof msg.streamingJobId === 'string' && msg.streamingJobId) return [];
    const actions = Array.isArray(msg.uiActions) ? msg.uiActions : [];
    return actions.filter(isAvailableFollowUp).slice(0, PHIL_MAX_FOLLOW_UPS);
  }
  return [];
}

/**
 * Up to three executable action or follow-up chips docked above the composer.
 */
export function PhilFollowUpChips({
  actions,
  disabled = false,
  onExecuteUiAction,
}: {
  actions: ReadonlyArray<PhilFollowUpAction>;
  disabled?: boolean;
  onExecuteUiAction?: ((action: PhilUiAction) => void | Promise<void>) | null;
}) {
  if (actions.length === 0 || !onExecuteUiAction) return null;
  return (
    <div
      className={styles.quickReplies}
      role="group"
      aria-label="Suggested follow-ups"
      data-testid="phil-follow-ups"
    >
      {actions.slice(0, PHIL_MAX_FOLLOW_UPS).map((action, index) => {
        const Icon = DOCK_CHIP_ICON[action.type] ?? CornerDownRight;
        return (
          <button
            key={`${index}-${action.type}-${action.label}`}
            type="button"
            className={styles.quickReply}
            style={CHIP_INNER_STYLE}
            disabled={disabled}
            onClick={() =>
              void onExecuteUiAction(
                action.type === 'seed_followup' ? { ...action, submit: true } : action,
              )
            }
          >
            <Icon size={14} strokeWidth={2.1} style={CHIP_ICON_STYLE} aria-hidden />
            <span>{action.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/**
 * What sits right above the composer field: only upfront clarifying questions
 * Phil asked (ask-first). Unsolicited suggestion pill bars are omitted so the
 * composer stays clean and uncluttered.
 */
export function PhilComposerPrompts({
  questions,
  question,
  domainRoom = null,
  readOnly,
  disabled,
  composerRef,
  onExecuteUiAction,
}: {
  questions?: ReadonlyArray<PhilAskFirstQuestion> | null;
  question?: PhilClarifyQuestion | null;
  laterCount?: number;
  domainRoom?: string | null;
  readOnly: boolean;
  disabled: boolean;
  composerRef: React.RefObject<HTMLTextAreaElement | null>;
  onExecuteUiAction?: ((action: PhilUiAction) => void | Promise<void>) | null;
}) {
  const messages = usePhilMessages();
  const hostWorkspace = usePhilHostWorkspace();
  const activeQuestions = useMemo<ReadonlyArray<PhilAskFirstQuestion> | null>(() => {
    if (readOnly) return null;
    if (questions && questions.length > 0) return questions;
    if (!question) return null;
    const last = messages[messages.length - 1] as
      { role?: unknown; clarifyQuestions?: unknown } | undefined;
    if (
      last?.role === 'assistant' &&
      Array.isArray(last.clarifyQuestions) &&
      last.clarifyQuestions.length > 0
    ) {
      return last.clarifyQuestions as PhilAskFirstQuestion[];
    }
    return [question];
  }, [readOnly, questions, question, messages]);
  const lastMessage = messages[messages.length - 1] as
    { role?: unknown; creationDraft?: unknown } | undefined;
  const lastCreationDraft = lastMessage?.role === 'assistant' ? lastMessage.creationDraft : null;
  const creationDraft = useMemo(
    () => normalizeCreationDraft(lastCreationDraft),
    [lastCreationDraft],
  );

  if (activeQuestions && activeQuestions.length > 0) {
    return (
      <PhilAskFirst
        questions={activeQuestions}
        domainRoom={domainRoom ?? hostWorkspace?.modeKey ?? null}
        disabled={disabled}
        composerRef={composerRef}
        onExecuteUiAction={onExecuteUiAction}
        creationDraft={creationDraft}
      />
    );
  }
  return null;
}
