import React from 'react';
import type {
  PhilV3CreationDraft,
  PhilV3CreationDraftField,
  PhilV3CreationDraftFieldState,
} from '@/types/philV3Envelope';
import { tint, workspaceAccent } from '@styles/palette';
import type { PhilUiAction } from '../runtime/philEnvelope';
import {
  OPEN_GATE,
  formatAskFirstDateTimeValue,
  getQuestionAnswerValues,
  inferAskFirstRoomFromQuestions,
  isNeutralChromeRoom,
  matchNumberKeyOption,
  resolveAskFirstAccent,
  type PhilAskFirstQuestion,
} from './philAskFirstHelpers';

/**
 * Ask-first v2 (thread 2): the why line, the Suggested option and the live
 * creation draft. All of it reads optional envelope fields, so a turn that
 * carries none of them renders exactly as before.
 */

/** How a draft field reads on screen; `asking` marks the question open now. */
export type PhilDraftFieldDisplayState = PhilV3CreationDraftFieldState | 'asking';

export interface PhilDraftDisplayField {
  key: string;
  label: string;
  value: string | null;
  state: PhilDraftFieldDisplayState;
  source: string | null;
}

export interface PhilDraftDisplay {
  capability: string;
  title: string;
  fields: PhilDraftDisplayField[];
}

/** The draft card lists at most this many fields, so a runaway payload cannot fill the window. */
export const MAX_DRAFT_FIELDS = 12;

const FIELD_STATES: ReadonlySet<string> = new Set<PhilV3CreationDraftFieldState>([
  'filled',
  'suggested',
  'empty',
]);

function nonEmptyText(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function normalizeField(raw: unknown): PhilV3CreationDraftField | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const candidate = raw as Record<string, unknown>;
  const key = nonEmptyText(candidate.key);
  const label = nonEmptyText(candidate.label);
  const state = candidate.state;
  if (!key || !label || typeof state !== 'string' || !FIELD_STATES.has(state)) return null;
  const value = nonEmptyText(candidate.value);
  const source = nonEmptyText(candidate.source);
  return {
    key,
    label,
    state: state as PhilV3CreationDraftFieldState,
    ...(value ? { value } : {}),
    ...(source ? { source } : {}),
  };
}

/** A well-formed creation draft, or null. Malformed fields are dropped, not guessed at. */
export function normalizeCreationDraft(raw: unknown): PhilV3CreationDraft | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const candidate = raw as Record<string, unknown>;
  const title = nonEmptyText(candidate.title);
  const capability = nonEmptyText(candidate.capability);
  if (!title || !capability || !Array.isArray(candidate.fields)) return null;
  const fields = candidate.fields
    .map(normalizeField)
    .filter((field): field is PhilV3CreationDraftField => field !== null)
    .slice(0, MAX_DRAFT_FIELDS);
  if (fields.length === 0) return null;
  return { capability, title, fields };
}

/** Index of the option Phil suggests, or null when the question names none in range. */
export function recommendedOptionIndex(question: PhilAskFirstQuestion | undefined): number | null {
  const index = question?.recommended;
  if (typeof index !== 'number' || !Number.isInteger(index) || index < 0) return null;
  return index < (question?.options?.length ?? 0) ? index : null;
}

/** The one line on why Phil asks, or null. */
export function questionWhy(question: PhilAskFirstQuestion | undefined): string | null {
  return nonEmptyText(question?.why);
}

/**
 * The draft as it reads right now: a field whose question has an answer shows
 * that answer, the field being asked shows `asking`, and every other field
 * keeps the state Phil sent. Display only; nothing here is saved.
 */
export function buildLiveDraft(
  draft: PhilV3CreationDraft,
  questions: ReadonlyArray<PhilAskFirstQuestion>,
  selectedByIdx: Record<number, string[]>,
  customByIdx: Record<number, string>,
  activeIndex: number,
): PhilDraftDisplay {
  const fields = draft.fields.map((field): PhilDraftDisplayField => {
    const qIdx = questions.findIndex((q) => q.fieldKey === field.key);
    if (qIdx >= 0) {
      const answers = getQuestionAnswerValues(qIdx, selectedByIdx, customByIdx);
      if (answers.length > 0) {
        return {
          key: field.key,
          label: field.label,
          value: answers.join(', '),
          state: 'filled',
          source: null,
        };
      }
      if (qIdx === activeIndex) {
        return { key: field.key, label: field.label, value: null, state: 'asking', source: null };
      }
    }
    return {
      key: field.key,
      label: field.label,
      value: field.value ?? null,
      state: field.state,
      source: field.source ?? null,
    };
  });
  return { capability: draft.capability, title: draft.title, fields };
}

const CAPABILITY_ACCENT_GROUPS: ReadonlyArray<[string, ReadonlyArray<string>]> = [
  [workspaceAccent.events, ['event', 'packet', 'committee', 'appointment']],
  [workspaceAccent.grants, ['grant', 'rfp', 'report', 'audit']],
  [
    workspaceAccent.financials,
    ['finance', 'financial', 'budget', 'fund', 'expense', 'invoice', 'disbursement', 'drawdown'],
  ],
  [workspaceAccent.programs, ['program', 'pantry']],
  [workspaceAccent.donors, ['donor', 'donation', 'pledge', 'receipt']],
  [workspaceAccent.campaigns, ['campaign', 'grantee']],
  [workspaceAccent.volunteers, ['volunteer', 'shift']],
  [workspaceAccent.verification, ['verification', 'compliance', 'resolution']],
  [workspaceAccent.team, ['team', 'member']],
];

const CAPABILITY_ROOM_ACCENT: Record<string, string> = Object.fromEntries(
  CAPABILITY_ACCENT_GROUPS.flatMap(([accent, keys]) => keys.map((k) => [k, accent])),
);

/** The accent of the workspace the draft would land in (`event-create` is Events), or null. */
export function draftAccentForCapability(capability: string): string | null {
  const noun =
    capability
      .trim()
      .toLowerCase()
      .split(/[-_.:]/)[0] ?? '';
  const singular = noun.endsWith('s') ? noun.slice(0, -1) : noun;
  return CAPABILITY_ROOM_ACCENT[singular] ?? null;
}

export interface AskFirstTurnVisuals {
  why: string | null;
  liveDraft: PhilDraftDisplay | null;
  rootStyle: React.CSSProperties;
}

/** Resolve why-hint, live creation draft, and workspace accent CSS variables for the active step. */
export function resolveAskFirstTurnVisuals(params: {
  activeQuestion: PhilAskFirstQuestion;
  creationDraft: PhilV3CreationDraft | null;
  resolvedQuestions: ReadonlyArray<PhilAskFirstQuestion>;
  selectedByIdx: Record<number, string[]>;
  customByIdx: Record<number, string>;
  safeIndex: number;
  domainRoom: string | null;
}): AskFirstTurnVisuals {
  const {
    activeQuestion,
    creationDraft,
    resolvedQuestions,
    selectedByIdx,
    customByIdx,
    safeIndex,
    domainRoom,
  } = params;
  const why = questionWhy(activeQuestion);
  const liveDraft = creationDraft
    ? buildLiveDraft(creationDraft, resolvedQuestions, selectedByIdx, customByIdx, safeIndex)
    : null;
  const explicitQuestionRoom = activeQuestion.room ?? resolvedQuestions.find((q) => q.room)?.room;
  const draftAccent = liveDraft ? draftAccentForCapability(liveDraft.capability) : null;
  const inferredRoom =
    !explicitQuestionRoom && !draftAccent && isNeutralChromeRoom(domainRoom)
      ? inferAskFirstRoomFromQuestions(resolvedQuestions, safeIndex)
      : null;
  const accentHex = explicitQuestionRoom
    ? resolveAskFirstAccent(explicitQuestionRoom)
    : (draftAccent ?? resolveAskFirstAccent(inferredRoom ?? domainRoom));
  const rootStyle = {
    '--phil-ask-accent': accentHex,
    '--phil-ask-accent-soft': tint(accentHex, 0.14),
    ...(liveDraft ? { '--phil-draft-accent': draftAccent ?? accentHex } : {}),
  } as React.CSSProperties;
  return { why, liveDraft, rootStyle };
}

export interface AskFirstTurnState {
  used: boolean;
  activeIndex: number;
  selectedByIdx: Record<number, string[]>;
  customByIdx: Record<number, string>;
  dateByIdx: Record<number, string>;
  timeByIdx: Record<number, string>;
}

export const EMPTY_ASK_FIRST_STATE: AskFirstTurnState = {
  used: false,
  activeIndex: 0,
  selectedByIdx: {},
  customByIdx: {},
  dateByIdx: {},
  timeByIdx: {},
};

export function applyDateTimeAnswer(
  prev: AskFirstTurnState,
  idx: number,
  nextDate: string,
  nextTime: string,
): AskFirstTurnState {
  return {
    ...prev,
    dateByIdx: { ...prev.dateByIdx, [idx]: nextDate },
    timeByIdx: { ...prev.timeByIdx, [idx]: nextTime },
    customByIdx: { ...prev.customByIdx, [idx]: formatAskFirstDateTimeValue(nextDate, nextTime) },
  };
}

export function useAskFirstTurnState(
  resolvedQuestions: ReadonlyArray<PhilAskFirstQuestion>,
  disabled: boolean,
  onExecuteUiAction?: ((action: PhilUiAction) => void | Promise<void>) | null,
) {
  const [state, setState] = React.useState(EMPTY_ASK_FIRST_STATE);
  const batchKey = resolvedQuestions.map((q) => `${q.header}\u0000${q.question}`).join('\u0001');
  React.useEffect(() => setState(EMPTY_ASK_FIRST_STATE), [batchKey]);

  const setActiveIndex = React.useCallback((next: number | ((prev: number) => number)) => {
    setState((prev) => ({
      ...prev,
      activeIndex: typeof next === 'function' ? next(prev.activeIndex) : next,
    }));
  }, []);

  const submitPrompt = React.useCallback(
    (prompt: string) => {
      if (disabled || state.used || !onExecuteUiAction || !prompt.trim()) return;
      setState((prev) => ({ ...prev, used: true }));
      void onExecuteUiAction({
        type: 'seed_followup',
        label: 'Ask-first answer',
        prompt,
        submit: true,
        gate: OPEN_GATE,
      });
    },
    [disabled, state.used, onExecuteUiAction],
  );

  return { state, setState, setActiveIndex, submitPrompt };
}

export function useAskFirstNumberKeys(params: {
  enabled: boolean;
  activeQuestion: PhilAskFirstQuestion | undefined;
  safeIndex: number;
  rootRef: React.RefObject<HTMLDivElement | null>;
  composerRef?: React.RefObject<HTMLTextAreaElement | null>;
  onSelect: (qIdx: number, label: string, isMulti: boolean) => void;
}) {
  const { enabled, activeQuestion, safeIndex, rootRef, composerRef, onSelect } = params;
  React.useEffect(() => {
    const options = activeQuestion?.options ?? [];
    if (!enabled || !activeQuestion || options.length === 0) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      const label = matchNumberKeyOption(event, options, rootRef.current, composerRef?.current);
      if (label !== null) onSelect(safeIndex, label, Boolean(activeQuestion.multiSelect));
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [enabled, activeQuestion, safeIndex, rootRef, composerRef, onSelect]);
}
