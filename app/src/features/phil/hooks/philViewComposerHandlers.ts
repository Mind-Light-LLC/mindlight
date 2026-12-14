import {
  useEffect,
  useRef,
  type ChangeEvent,
  type Dispatch,
  type RefObject,
  type SetStateAction,
} from 'react';
import { validatePhilAttachmentFile } from '@api';
import { MAX_WORKSPACE_FILE_SIZE, validateDocumentFile } from '@lib/uploadGuard';
import type { PhilApproverMention } from '../types';
import type { PhilSendOptions } from './usePhilNetwork';
import {
  PHIL_OPEN_FILE_UPLOAD_EVENT,
  type PhilOpenFileUploadDetail,
} from '../runtime/philUiActionBus';

export const PHIL_COMPOSER_ACCEPT =
  '.pdf,.docx,.xlsx,.csv,.txt,.md,image/jpeg,image/png,image/webp,image/gif';

export const PHIL_STAGE_DOCUMENT_EVENT = 'mindlight:phil-stage-document';

const UNSUPPORTED_ATTACHMENT_MESSAGE =
  'Phil can read PDF, Word (.docx), Excel (.xlsx), CSV, text, Markdown, JPEG, PNG, GIF, and WebP files.';

export function validatePhilComposerAttachment(
  file: File,
): { ok: true } | { ok: false; message: string } {
  const primary = validatePhilAttachmentFile(file);
  if (!('message' in primary)) {
    return { ok: true };
  }
  if (
    primary.message.includes('MB or smaller') ||
    primary.message.includes('Legacy .doc and .xls')
  ) {
    return { ok: false, message: primary.message };
  }

  const docCheck = validateDocumentFile(file, { maxSize: MAX_WORKSPACE_FILE_SIZE });
  if (docCheck.valid) {
    return { ok: true };
  }
  if (docCheck.reason && /too large|security reasons/i.test(docCheck.reason)) {
    return { ok: false, message: docCheck.reason };
  }
  return { ok: false, message: UNSUPPORTED_ATTACHMENT_MESSAGE };
}

export function handlePhilComposerFileChange(
  e: ChangeEvent<HTMLInputElement>,
  setAttachment: Dispatch<SetStateAction<File | null>>,
  onRejected: (message: string) => void,
): boolean {
  const file = e.target.files?.[0];
  if (!file) return false;
  const validation = validatePhilComposerAttachment(file);
  if ('message' in validation) {
    e.target.value = '';
    onRejected(validation.message);
    return false;
  }
  setAttachment(file);
  return true;
}

export interface PhilStageDocumentPayload {
  prompt: string;
  workspaceFileId: string | null;
  title: string | null;
  submit: boolean;
}

const claimedStageDocumentEvents = new WeakSet<Event>();

const cleanNonEmptyString = (value: unknown): string | null =>
  typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;

export function parsePhilStageDocumentEvent(event: Event): PhilStageDocumentPayload | null {
  const detail = (event as CustomEvent<Record<string, unknown> | null | undefined>).detail;
  if (!detail || typeof detail !== 'object') return null;

  const rawId =
    cleanNonEmptyString(detail.workspaceFileId) ??
    cleanNonEmptyString(detail.fileId) ??
    cleanNonEmptyString(detail.id);
  const workspaceFileId = rawId ? rawId.replace(/^workspace_file-/, '') : null;
  const title =
    cleanNonEmptyString(detail.title) ??
    cleanNonEmptyString(detail.fileName) ??
    cleanNonEmptyString(detail.name);
  const explicitPrompt = cleanNonEmptyString(detail.prompt);

  if (!explicitPrompt && !title && !workspaceFileId) return null;

  const prompt = explicitPrompt
    ? explicitPrompt
    : title && workspaceFileId
      ? `Stage workspace updates from "${title}" (workspaceFileId: ${workspaceFileId}).`
      : title
        ? `Stage workspace updates from "${title}".`
        : `Stage workspace updates from uploaded file (workspaceFileId: ${workspaceFileId}).`;

  const submit = detail.submit !== false && detail.submitImmediately !== false;
  return { prompt, workspaceFileId, title, submit };
}

export function claimPhilStageDocumentEvent(event: Event): PhilStageDocumentPayload | null {
  if (claimedStageDocumentEvents.has(event)) return null;
  const parsed = parsePhilStageDocumentEvent(event);
  if (!parsed) return null;
  claimedStageDocumentEvents.add(event);
  return parsed;
}

export function usePhilStageDocumentListener(
  onStage: (payload: PhilStageDocumentPayload) => void,
  enabled = true,
): void {
  const onStageRef = useRef(onStage);
  onStageRef.current = onStage;

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return undefined;
    const handler = (event: Event) => {
      const payload = claimPhilStageDocumentEvent(event);
      if (!payload) return;
      onStageRef.current(payload);
    };
    window.addEventListener(PHIL_STAGE_DOCUMENT_EVENT, handler);
    return () => window.removeEventListener(PHIL_STAGE_DOCUMENT_EVENT, handler);
  }, [enabled]);
}

export function usePhilComposerStageDocumentBridge({
  composerLocked,
  readOnly,
  handleSend,
  setInput,
  textareaRef,
}: {
  composerLocked: boolean;
  readOnly: boolean;
  handleSend: (opts?: PhilSendOptions) => void;
  setInput: Dispatch<SetStateAction<string>>;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
}): void {
  usePhilStageDocumentListener((payload) => {
    if (payload.submit && !composerLocked) {
      handleSend({
        promptOverride: payload.prompt,
        ...(payload.workspaceFileId
          ? {
              sourceContext: {
                kind: 'workspace_file_stage',
                workspaceFileId: payload.workspaceFileId,
                ...(payload.title ? { title: payload.title } : {}),
              },
            }
          : {}),
      });
      return;
    }
    setInput(payload.prompt);
    textareaRef.current?.focus();
  }, !readOnly);
}

const claimedOpenFileUploadEvents = new WeakSet<Event>();

export function usePhilComposerOpenFileUploadBridge({
  readOnly,
  fileInputRef,
  requestAttach,
}: {
  readOnly: boolean;
  fileInputRef: RefObject<HTMLInputElement | null>;
  requestAttach: () => void;
}): void {
  const requestAttachRef = useRef(requestAttach);
  requestAttachRef.current = requestAttach;

  useEffect(() => {
    if (readOnly || typeof window === 'undefined') return undefined;
    const handler = (event: Event) => {
      if (claimedOpenFileUploadEvents.has(event)) return;
      claimedOpenFileUploadEvents.add(event);
      const detail = (event as CustomEvent<PhilOpenFileUploadDetail | null | undefined>).detail;
      const customAccept =
        typeof detail?.accept === 'string' && detail.accept.trim().length > 0
          ? detail.accept.trim()
          : null;
      if (fileInputRef.current) {
        fileInputRef.current.accept = customAccept ?? PHIL_COMPOSER_ACCEPT;
      }
      requestAttachRef.current();
    };
    window.addEventListener(PHIL_OPEN_FILE_UPLOAD_EVENT, handler);
    return () => window.removeEventListener(PHIL_OPEN_FILE_UPLOAD_EVENT, handler);
  }, [readOnly, fileInputRef]);
}

export function dispatchComposerSendWithRoute(
  pendingRouteRef: { current: { modeKey: string } | null },
  approvers: readonly PhilApproverMention[],
  clearApprovers: () => void,
  handleSend: (opts?: PhilSendOptions) => void,
): void {
  const route = pendingRouteRef.current;
  const attached = approvers.length > 0 ? [...approvers] : undefined;
  if (attached) clearApprovers();
  if (route) {
    pendingRouteRef.current = null;
    handleSend({ modeKey: route.modeKey, ...(attached ? { approvers: attached } : {}) });
    return;
  }
  if (attached) {
    handleSend({ approvers: attached });
    return;
  }
  handleSend();
}
