import { describe, expect, it } from 'vitest';
import {
  PHIL_STAGE_DOCUMENT_EVENT,
  dispatchStageDocumentUpdates,
  type StageDocumentUpdatesDetail,
} from './stageDocumentUpdates';

describe('dispatchStageDocumentUpdates', () => {
  it('normalizes fields and dispatches both mindlight:phil-stage-document and open-phil', () => {
    const staged: StageDocumentUpdatesDetail[] = [];
    const opened: Array<Record<string, unknown>> = [];
    const onStage = (e: Event) =>
      staged.push((e as CustomEvent<StageDocumentUpdatesDetail>).detail);
    const onOpen = (e: Event) => opened.push((e as CustomEvent<Record<string, unknown>>).detail);

    window.addEventListener(PHIL_STAGE_DOCUMENT_EVENT, onStage);
    window.addEventListener('open-phil', onOpen);

    try {
      dispatchStageDocumentUpdates({
        workspaceFileId: '  wf-123  ',
        title: '  FY26 Audit Letter.pdf  ',
        documentType: '  audit_letter  ',
        discipline: 'finances',
      });

      expect(staged).toEqual([
        {
          workspaceFileId: 'wf-123',
          title: 'FY26 Audit Letter.pdf',
          documentType: 'audit_letter',
          discipline: 'finances',
        },
      ]);
      expect(opened).toHaveLength(1);
      expect(opened[0]).toEqual({
        prompt:
          'Review "FY26 Audit Letter.pdf" (audit_letter) and stage proposed workspace updates for my approval.',
        modeKey: 'phil',
        submitImmediately: true,
        sourceContext: {
          source: 'workspace_file_stage',
          workspaceFileId: 'wf-123',
          title: 'FY26 Audit Letter.pdf',
          documentType: 'audit_letter',
          discipline: 'finances',
        },
      });
    } finally {
      window.removeEventListener(PHIL_STAGE_DOCUMENT_EVENT, onStage);
      window.removeEventListener('open-phil', onOpen);
    }
  });

  it('falls back to generic document wording when title and documentType are blank and respects preventDefault', () => {
    const opened: Array<Record<string, unknown>> = [];
    const cancelStage = (e: Event) => e.preventDefault();
    const onOpen = (e: Event) => opened.push((e as CustomEvent<Record<string, unknown>>).detail);

    window.addEventListener(PHIL_STAGE_DOCUMENT_EVENT, cancelStage);
    window.addEventListener('open-phil', onOpen);
    try {
      dispatchStageDocumentUpdates({
        workspaceFileId: 'wf-456',
        title: '   ',
        documentType: null,
        discipline: null,
      });
      expect(opened).toHaveLength(0);
    } finally {
      window.removeEventListener(PHIL_STAGE_DOCUMENT_EVENT, cancelStage);
      window.removeEventListener('open-phil', onOpen);
    }

    window.addEventListener('open-phil', onOpen);
    try {
      dispatchStageDocumentUpdates({
        workspaceFileId: 'wf-456',
        title: null,
        documentType: null,
        discipline: null,
      });
      expect(opened).toHaveLength(1);
      expect(opened[0].prompt).toBe(
        'Review "this uploaded document" and stage proposed workspace updates for my approval.',
      );
    } finally {
      window.removeEventListener('open-phil', onOpen);
    }
  });

  it('ignores calls with an empty workspaceFileId', () => {
    let count = 0;
    const onStage = () => {
      count += 1;
    };
    window.addEventListener(PHIL_STAGE_DOCUMENT_EVENT, onStage);
    try {
      dispatchStageDocumentUpdates({
        workspaceFileId: '   ',
        title: 'Ignored',
        documentType: null,
        discipline: null,
      });
      expect(count).toBe(0);
    } finally {
      window.removeEventListener(PHIL_STAGE_DOCUMENT_EVENT, onStage);
    }
  });
});
