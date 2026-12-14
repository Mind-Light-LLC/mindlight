import type { Discipline } from '@lib/disciplines';

export const PHIL_STAGE_DOCUMENT_EVENT = 'mindlight:phil-stage-document';

export interface StageDocumentUpdatesDetail {
  workspaceFileId: string;
  title: string | null;
  documentType: string | null;
  discipline: Discipline | null;
}

function buildStageDocumentPrompt(detail: StageDocumentUpdatesDetail): string {
  const name = detail.title?.trim() || 'this uploaded document';
  const docType = detail.documentType?.trim() ? ` (${detail.documentType.trim()})` : '';
  return `Review "${name}"${docType} and stage proposed workspace updates for my approval.`;
}

export function dispatchStageDocumentUpdates(detail: StageDocumentUpdatesDetail): void {
  if (typeof window === 'undefined' || !detail.workspaceFileId.trim()) return;

  const normalized: StageDocumentUpdatesDetail = {
    workspaceFileId: detail.workspaceFileId.trim(),
    title: detail.title?.trim() || null,
    documentType: detail.documentType?.trim() || null,
    discipline: detail.discipline ?? null,
  };

  const stageEvent = new CustomEvent<StageDocumentUpdatesDetail>(PHIL_STAGE_DOCUMENT_EVENT, {
    cancelable: true,
    detail: normalized,
  });
  const shouldOpenPhil = window.dispatchEvent(stageEvent);

  if (shouldOpenPhil) {
    window.dispatchEvent(
      new CustomEvent('open-phil', {
        detail: {
          prompt: buildStageDocumentPrompt(normalized),
          modeKey: 'phil',
          submitImmediately: true,
          sourceContext: {
            source: 'workspace_file_stage',
            workspaceFileId: normalized.workspaceFileId,
            title: normalized.title,
            documentType: normalized.documentType,
            discipline: normalized.discipline,
          },
        },
      }),
    );
  }
}
