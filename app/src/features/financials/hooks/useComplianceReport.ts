import { useState, useEffect, useCallback, useRef } from 'react';
import { financialsApi } from '@api';
import {
  generateComplianceAnalysis,
  isComplianceAnalysisUnavailable,
  rewriteNarrative,
} from '@lib/aiService';
import {
  toComplianceDraft,
  type ComplianceDraft,
  type DraftFailure,
  type NarrativeDraft,
} from './complianceDraftModel';
import type { build990Data } from '../utils/form990Utils';
import { persistComplianceDraft, loadComplianceDraft } from './complianceDraftPersistence';

const CURRENT_FISCAL_YEAR = new Date().getFullYear();

type ReportInput = {
  nonprofit: { id?: string; [key: string]: unknown } | null;
  data990: ReturnType<typeof build990Data>;
  donations: unknown[];
  contextSummary?: string;
};

export const useComplianceReport = ({
  nonprofit,
  data990,
  donations,
  contextSummary = '',
}: ReportInput) => {
  const [report, setReport] = useState<ComplianceDraft | null>(null);
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [rewriting, setRewriting] = useState(false);
  const [lastAnalyzed, setLastAnalyzed] = useState<Date | null>(null);
  const [draftError, setDraftError] = useState<DraftFailure | null>(null);
  const [readAttempt, setReadAttempt] = useState(0);
  const [narrative, setNarrative] = useState('');
  const [savedNarrative, setSavedNarrative] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<NarrativeDraft[]>([]);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const nonprofitId = nonprofit?.id;
  const activeOrgRef = useRef(nonprofitId);
  activeOrgRef.current = nonprofitId;

  const saveToDB = useCallback(
    async (reportData: ComplianceDraft) => {
      if (!nonprofitId) return null;
      try {
        const data = await persistComplianceDraft(
          nonprofitId,
          CURRENT_FISCAL_YEAR,
          data990,
          reportData,
        );
        if (activeOrgRef.current === nonprofitId) {
          setReport({ ...reportData, _dbId: data.id });
          setSavedNarrative(reportData.partIIINarrative);
          setLastAnalyzed(new Date());
          setDraftError(null);
        }
        return data;
      } catch (err) {
        if (activeOrgRef.current === nonprofitId) setDraftError('save');
        console.error('Failed to save compliance report:', err);
        return null;
      }
    },
    [nonprofitId, data990],
  );

  const runAnalysis = useCallback(async () => {
    if (!nonprofitId) return;
    setAnalyzing(true);
    try {
      const result = await generateComplianceAnalysis({
        nonprofit,
        data990,
        donations,
        contextSummary,
      });

      if (activeOrgRef.current !== nonprofitId) return;
      const draft = toComplianceDraft(result);
      if (isComplianceAnalysisUnavailable(result) || !draft?.partIIINarrative.trim()) {
        setDraftError('generate');
        return;
      }

      if (draft) {
        setDraftError(null);
        const newDrafts = [
          {
            text: draft.partIIINarrative,
            timestamp: new Date().toISOString(),
            source: 'ai',
          },
          ...drafts,
        ].slice(0, 10); // Keep last 10 drafts

        const fullReport = {
          ...draft,
          partIIIDrafts: newDrafts,
        };

        setReport(fullReport);
        setNarrative(draft.partIIINarrative);
        setDrafts(newDrafts);
        await saveToDB(fullReport);
      }
    } catch (err) {
      if (activeOrgRef.current === nonprofitId) setDraftError('generate');
      console.error('Compliance analysis failed:', err);
    } finally {
      if (activeOrgRef.current === nonprofitId) setAnalyzing(false);
    }
  }, [nonprofit, nonprofitId, data990, donations, drafts, saveToDB, contextSummary]);

  const handleRewrite = useCallback(
    async (tone: string, instruction = '') => {
      if (!nonprofitId || !narrative || draftError === 'read') return;
      let failure: DraftFailure = 'generate';
      setRewriting(true);
      try {
        const rewritten = await rewriteNarrative({
          narrative,
          tone,
          instruction,
          data990,
          contextSummary,
        });
        if (activeOrgRef.current !== nonprofitId) return;

        if (typeof rewritten === 'string' && rewritten && rewritten !== narrative) {
          const newDrafts = [
            {
              text: rewritten,
              timestamp: new Date().toISOString(),
              source: 'rewrite',
              tone,
              instruction: instruction || undefined,
            },
            ...drafts,
          ].slice(0, 10);

          failure = 'save';
          setNarrative(rewritten);
          setDrafts(newDrafts);
          setDraftError('save');

          if (report?._dbId) {
            const { data, error } = await financialsApi.updateComplianceNarrative(
              report._dbId,
              rewritten,
              newDrafts,
            );
            if (error || data?.id !== report._dbId)
              throw error || new Error('Draft update returned no record');
            if (activeOrgRef.current === nonprofitId) {
              setSavedNarrative(rewritten);
              setDraftError(null);
            }
          }
        }
      } catch (err) {
        if (activeOrgRef.current === nonprofitId) setDraftError(failure);
        console.error('Narrative rewrite failed:', err);
      } finally {
        if (activeOrgRef.current === nonprofitId) setRewriting(false);
      }
    },
    [narrative, data990, drafts, report?._dbId, contextSummary, nonprofitId, draftError],
  );

  const updateNarrative = useCallback(
    (text: string) => {
      setNarrative(text);
      setDraftError((previous) => (previous === 'read' ? previous : 'save'));

      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(async () => {
        if (report?._dbId) {
          const { data, error } = await financialsApi.updateComplianceNarrative(
            report._dbId,
            text,
            drafts,
          );
          if (activeOrgRef.current === nonprofitId) {
            const saved = !error && data?.id === report._dbId;
            setDraftError(saved ? null : 'save');
            if (saved) setSavedNarrative(text);
          }
        }
      }, 1500);
    },
    [report?._dbId, drafts, nonprofitId],
  );

  const restoreDraft = useCallback(
    async (index: number) => {
      const draft = drafts[index];
      if (draft?.text) {
        setNarrative(draft.text);
        setDraftError('save');

        if (report?._dbId) {
          const { data, error } = await financialsApi.updateComplianceNarrative(
            report._dbId,
            draft.text,
            drafts,
          );
          if (activeOrgRef.current === nonprofitId) {
            const saved = !error && data?.id === report._dbId;
            setDraftError(saved ? null : 'save');
            if (saved) setSavedNarrative(draft.text);
          }
        }
      }
    },
    [drafts, report?._dbId, nonprofitId],
  );

  useEffect(() => {
    let cancelled = false;

    const init = async () => {
      setLoading(true);
      setReport(null);
      setNarrative('');
      setSavedNarrative(null);
      setDrafts([]);
      setLastAnalyzed(null);
      setDraftError(null);
      setAnalyzing(false);
      setRewriting(false);
      if (!nonprofitId) {
        setLoading(false);
        return;
      }

      const stored = await loadComplianceDraft(nonprofitId, CURRENT_FISCAL_YEAR);
      const existing = isComplianceAnalysisUnavailable(stored) ? null : toComplianceDraft(stored);

      if (!cancelled && existing) {
        setReport({ ...existing, _dbId: stored.id });
        setNarrative(existing.partIIINarrative);
        setSavedNarrative(existing.partIIINarrative);
        setDrafts(existing.partIIIDrafts);
        const updatedAt = new Date(stored.updated_at);
        setLastAnalyzed(Number.isNaN(updatedAt.getTime()) ? null : updatedAt);
        setLoading(false);
      } else if (!cancelled) {
        setLoading(false);
        runAnalysis();
      }
    };

    init().catch(() => {
      if (!cancelled) {
        setDraftError('read');
        setLoading(false);
      }
    });

    return () => {
      cancelled = true;
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
    // Reload only for an organization change or an explicit read retry.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nonprofitId, readAttempt]);

  return {
    report,
    loading,
    analyzing,
    rewriting,
    narrative,
    narrativeSaved:
      Boolean(report?._dbId) && savedNarrative !== null && narrative === savedNarrative,
    drafts,
    lastAnalyzed,
    analysisFailed: draftError !== null,
    draftError,

    runAnalysis: async () => {
      if (draftError === 'read') setReadAttempt((attempt) => attempt + 1);
      else if (draftError === 'save')
        await saveToDB({ partIIINarrative: narrative, partIIIDrafts: drafts });
      else await runAnalysis();
    },
    handleRewrite,
    updateNarrative,
    restoreDraft,
  };
};
