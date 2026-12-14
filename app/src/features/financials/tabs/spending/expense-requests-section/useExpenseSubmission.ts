import { useRef, useState } from 'react';
import { EXPENSE_SUBMISSION_ERROR } from './helpers';

interface ExpenseDraft {
  description: string;
  amount: string;
  category: string;
  date: string;
  notes: string;
}

type SubmissionPhase = 'idle' | 'uploading' | 'saving';
type ActivePhase = Exclude<SubmissionPhase, 'idle'>;
type SubmissionWork = (setPhase: (phase: ActivePhase) => void) => Promise<void>;
const emptyDraft = (): ExpenseDraft => ({
  description: '',
  amount: '',
  category: 'meals',
  date: new Date().toISOString().split('T')[0],
  notes: '',
});

export function useExpenseSubmission() {
  const [form, setForm] = useState<ExpenseDraft>(emptyDraft);
  const [phase, setPhase] = useState<SubmissionPhase>('idle');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const inFlight = useRef(false);

  const updateForm = (update: Partial<ExpenseDraft>) => {
    if (!inFlight.current) setForm((current) => ({ ...current, ...update }));
  };

  const runSubmission = async (work: SubmissionWork) => {
    if (inFlight.current || !form.description.trim() || !form.amount) return;
    inFlight.current = true;
    setUploadError(null);
    setSubmitError(null);
    setPhase('saving');
    const progress: { phase: ActivePhase } = { phase: 'saving' };

    try {
      await work((phase) => {
        progress.phase = phase;
        setPhase(phase);
      });
      setForm(emptyDraft());
    } catch (error: unknown) {
      const fallback =
        progress.phase === 'uploading' ? 'Could not attach the receipt.' : EXPENSE_SUBMISSION_ERROR;
      const message = error instanceof Error && error.message ? error.message : fallback;
      if (progress.phase === 'uploading') setUploadError(message);
      else setSubmitError(message);
    } finally {
      inFlight.current = false;
      setPhase('idle');
    }
  };

  return {
    form,
    updateForm,
    uploadError,
    submitError,
    runSubmission,
    isPending: () => inFlight.current,
    clearUploadError: () => setUploadError(null),
    isSubmitting: phase !== 'idle',
    uploading: phase === 'uploading',
  };
}
