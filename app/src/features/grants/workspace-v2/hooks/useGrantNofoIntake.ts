/**
 * Shared NOFO/RFP PDF intake hook for the portfolio upload bar and uploader UI.
 *
 * When `parse-rfp-intake` returns `{ staged: true, workItemId }`, intake runs
 * only read-only eligibility analysis and pauses until an approver commits via
 * `commitStaged` (or discards via `discardStaged`). Zero grant, application,
 * requirement, or section rows are written before approval.
 */
import { useCallback, useRef, useState } from 'react';
import { assistantActions, grantsApi, intelligenceApi } from '@api';
import { extractGrantPdfDocument } from '../../utils/extractGrantPdfText';
import type { IntakeStatus, UploadedNofoDocument } from '../../types/intake';
import { buildUploadedNofoDocument } from './buildUploadedNofoDocument';
import {
  commitNofoWorkspace,
  runNofoEligibilityAnalysis,
  type AnalyzedNofoEligibility,
} from './commitNofoWorkspace';
import type { NofoIntakeCompletePayload as BaseNofoIntakeCompletePayload } from './nofoEligibilityResult';

export type NofoIntakeCompletePayload = BaseNofoIntakeCompletePayload & {
  stagedWorkItemId?: string | null;
};

type ErrorSubtype = 'invalid_type' | 'parse_failure' | 'network_error';

interface IntakeError {
  subtype: ErrorSubtype;
  message: string;
}

interface StagedNofoContext {
  workItemId: string;
  file: File;
  pageCount: number;
  charCount: number;
  grantTitle: string;
  parseResult: Record<string, unknown>;
  solicParsed: Record<string, unknown> | null;
  analyzed: AnalyzedNofoEligibility;
}

const ERROR_MESSAGES: Record<ErrorSubtype, string> = {
  invalid_type: 'Please upload a PDF file.',
  parse_failure: '',
  network_error: 'Connection error. Check your internet and try again.',
};

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

function isNetworkMessage(msg: string): boolean {
  const lower = msg.toLowerCase();
  return lower.includes('network') || lower.includes('timeout') || lower.includes('fetch');
}

export interface UseGrantNofoIntakeOptions {
  nonprofitId: string;
  onComplete: (payload: NofoIntakeCompletePayload) => void;
}

export function useGrantNofoIntake({ nonprofitId, onComplete }: UseGrantNofoIntakeOptions) {
  const [status, setStatus] = useState<IntakeStatus>('idle');
  const [error, setErrorState] = useState<IntakeError | null>(null);
  const [document, setDocument] = useState<UploadedNofoDocument | null>(null);
  const stagedContextRef = useRef<StagedNofoContext | null>(null);

  const setError = useCallback((subtype: ErrorSubtype, overrideMessage?: string) => {
    setErrorState({
      subtype,
      message: overrideMessage ?? ERROR_MESSAGES[subtype],
    });
    setStatus('error');
  }, []);

  /** Clears the error and returns to idle. Keeps the uploaded-document card. */
  const reset = useCallback(() => {
    setStatus('idle');
    setErrorState(null);
  }, []);

  /** Clears the card too, so the tab returns to its empty upload state. */
  const clearDocument = useCallback(() => {
    setStatus('idle');
    setErrorState(null);
    setDocument(null);
    stagedContextRef.current = null;
  }, []);

  const processFile = useCallback(
    async (file: File) => {
      const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
      if (!isPdf) {
        setError('invalid_type');
        return;
      }

      try {
        setStatus('uploading');
        let text: string;
        let pageCount = 0;
        try {
          const extractedPdf = await extractGrantPdfDocument(file);
          text = extractedPdf.text;
          pageCount = extractedPdf.pageCount;
        } catch (err) {
          setError(
            'parse_failure',
            err instanceof Error ? err.message : 'Could not read this PDF.',
          );
          return;
        }

        setStatus('parsing');
        const titleGuess = file.name
          .replace(/\.pdf$/i, '')
          .replace(/[-_]+/g, ' ')
          .trim()
          .split(' ')
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
          .join(' ');

        let parseResult: Record<string, unknown>;
        try {
          const { data, error: invokeErr } = await grantsApi.parseRfpIntake({
            nonprofitId,
            grantText: text,
            fileName: file.name,
            titleGuess,
          });
          if (invokeErr) {
            throw new Error(
              (invokeErr as { message?: string }).message ?? 'NOFO extraction failed.',
            );
          }
          parseResult = (data as Record<string, unknown>) ?? {};
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          const isNet = isNetworkMessage(msg);
          setError(isNet ? 'network_error' : 'parse_failure', isNet ? undefined : msg);
          return;
        }

        const stagedWorkItemId =
          parseResult.staged === true && typeof parseResult.workItemId === 'string'
            ? parseResult.workItemId
            : null;

        if (stagedWorkItemId) {
          setStatus('writing');
          const analyzed = await runNofoEligibilityAnalysis(nonprofitId, text);
          const proposal = asRecord(parseResult.proposal);
          const solicParsed = asRecord(proposal?.solicitationParsed);
          const grantTitle =
            (typeof proposal?.title === 'string' && proposal.title.trim()) ||
            (typeof proposal?.funderName === 'string' && proposal.funderName.trim()) ||
            titleGuess;

          stagedContextRef.current = {
            workItemId: stagedWorkItemId,
            file,
            pageCount,
            charCount: text.length,
            grantTitle,
            parseResult,
            solicParsed,
            analyzed,
          };

          setStatus('done');
          onComplete({
            applicationId: '',
            stagedWorkItemId,
            grantTitle,
            eligibility: analyzed.eligibility,
            eligibilityError: analyzed.eligibilityErrorMessage,
            stepOutcomes: [],
          });
          return;
        }

        const grantRow = asRecord(parseResult.grant) ?? {};
        const grantId = typeof grantRow.id === 'string' ? grantRow.id : null;
        if (!grantId) {
          setError('parse_failure', 'No grant record was returned from the extractor.');
          return;
        }

        setStatus('writing');
        const applicationId = await grantsApi.findApplicationIdByGrant(nonprofitId, grantId);
        if (!applicationId) {
          setError('parse_failure', 'Could not locate the created application record.');
          return;
        }

        const solicParsed = asRecord(grantRow.solicitation_parsed);
        const grantTitle =
          (typeof grantRow.title === 'string' && grantRow.title.trim()) ||
          (typeof grantRow.funder_name === 'string' && grantRow.funder_name.trim()) ||
          titleGuess;

        const analyzed = await runNofoEligibilityAnalysis(nonprofitId, text);
        const committed = await commitNofoWorkspace({
          applicationId,
          nonprofitId,
          fileName: file.name,
          grantTitle,
          solicParsed,
          analyzed,
        });

        setDocument(
          buildUploadedNofoDocument({
            file,
            pageCount,
            charCount: text.length,
            applicationId,
            grantTitle,
            parseResult,
            milestoneCount: committed.milestoneCount,
            eligibility: committed.eligibility,
            eligibilityError: committed.eligibilityErrorMessage,
            uploadedAt: new Date().toISOString(),
          }),
        );

        setStatus('done');
        onComplete({
          applicationId,
          grantTitle,
          eligibility: committed.eligibility,
          eligibilityError: committed.eligibilityErrorMessage,
          stepOutcomes: committed.stepOutcomes,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        const isNet = isNetworkMessage(msg);
        setError(isNet ? 'network_error' : 'parse_failure', isNet ? undefined : msg);
      }
    },
    [nonprofitId, onComplete, setError],
  );

  const commitStaged = useCallback(
    async (workItemId?: string) => {
      const staged = stagedContextRef.current;
      const targetWorkItemId = workItemId ?? staged?.workItemId ?? '';
      if (!targetWorkItemId) {
        throw new Error('No staged NOFO intake is available to commit.');
      }

      const execResult = await assistantActions.executeWorkItem(targetWorkItemId);
      if (!execResult.success) {
        throw new Error(execResult.message || 'Could not approve staged NOFO.');
      }

      const execData = asRecord(execResult.data);
      const grantRow = asRecord(execData?.grant);
      const grantId = typeof grantRow?.id === 'string' ? grantRow.id : null;
      const applicationId =
        (typeof execData?.applicationId === 'string' && execData.applicationId) ||
        (grantId ? await grantsApi.findApplicationIdByGrant(nonprofitId, grantId) : null);

      if (!applicationId) {
        throw new Error('Could not locate the created application record.');
      }

      const grantTitle =
        (typeof grantRow?.title === 'string' && grantRow.title.trim()) ||
        staged?.grantTitle ||
        'Imported Grant';
      const solicParsed = asRecord(grantRow?.solicitation_parsed) ?? staged?.solicParsed ?? null;
      const analyzed: AnalyzedNofoEligibility = staged?.analyzed ?? {
        eligibility: null,
        eligibilityErrorMessage: null,
        eligibilityRaw: null,
        eligibilityTrailPayload: null,
        warningCount: 0,
        criteriaCount: 0,
      };

      const committed = await commitNofoWorkspace({
        applicationId,
        nonprofitId,
        fileName: staged?.file.name ?? 'uploaded-nofo.pdf',
        grantTitle,
        solicParsed,
        analyzed,
      });

      if (staged) {
        setDocument(
          buildUploadedNofoDocument({
            file: staged.file,
            pageCount: staged.pageCount,
            charCount: staged.charCount,
            applicationId,
            grantTitle,
            parseResult: {
              ...staged.parseResult,
              ...(grantRow ? { grant: grantRow } : {}),
            },
            milestoneCount: committed.milestoneCount,
            eligibility: committed.eligibility,
            eligibilityError: committed.eligibilityErrorMessage,
            uploadedAt: new Date().toISOString(),
          }),
        );
      }

      stagedContextRef.current = null;
      return {
        applicationId,
        grantTitle,
        stepOutcomes: committed.stepOutcomes,
      };
    },
    [nonprofitId],
  );

  const discardStaged = useCallback(async (workItemId?: string) => {
    const targetWorkItemId = workItemId ?? stagedContextRef.current?.workItemId ?? '';
    stagedContextRef.current = null;
    if (!targetWorkItemId) return;
    await intelligenceApi.rejectWorkItem({
      workItemId: targetWorkItemId,
      resolutionNote: 'Discarded from NOFO intake modal.',
    });
  }, []);

  const handleFiles = useCallback(
    (files: FileList | null) => {
      if (!files?.length || status === 'uploading' || status === 'parsing' || status === 'writing')
        return;
      setErrorState(null);
      void processFile(files[0]);
    },
    [processFile, status],
  );

  return {
    status,
    error,
    document,
    processFile,
    handleFiles,
    commitStaged,
    discardStaged,
    reset,
    clearDocument,
    isBusy: status === 'uploading' || status === 'parsing' || status === 'writing',
  };
}
