import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, MessageSquare, ShieldCheck } from 'lucide-react';
import {
  phoneQuestionnairesApi,
  type PhoneQuestionnaireAudience,
  type PhoneQuestionnaireSummary,
  type PhoneQuestionnaireWorkItem,
} from '@api';
import CustomSelect from '@components/ui/CustomSelect';
import { SurfaceState } from '@components/ui/SurfaceState';
import { FONT } from './constants';
import { PhoneQuestionnaireWorkItemList } from './PhoneQuestionnaireWorkItemList';

interface PhoneQuestionnaireDispatchCardProps {
  nonprofitId?: string;
}

const DEFAULT_PROMPT =
  'Ask volunteers their T-shirt size, dietary restrictions, and whether they prefer 25 lb crates or check-in table';

const AUDIENCE_OPTIONS = [
  { value: 'volunteers', label: 'Active Volunteers' },
  { value: 'participants', label: 'Program Participants' },
  { value: 'all', label: 'Volunteers & Participants' },
];

export const PhoneQuestionnaireDispatchCard = ({
  nonprofitId,
}: PhoneQuestionnaireDispatchCardProps) => {
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [audience, setAudience] = useState<PhoneQuestionnaireAudience>('volunteers');
  const [selectedFormId, setSelectedFormId] = useState<string>('');
  const [prompt, setPrompt] = useState<string>(DEFAULT_PROMPT);
  const [canApprove, setCanApprove] = useState(false);
  const [addressableCount, setAddressableCount] = useState(0);
  const [forms, setForms] = useState<PhoneQuestionnaireSummary[]>([]);
  const [workItems, setWorkItems] = useState<PhoneQuestionnaireWorkItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    if (!nonprofitId) return;
    setLoading(true);
    setError(null);
    const res = await phoneQuestionnairesApi.getStatus(nonprofitId, audience);
    setLoading(false);
    if (res.error || !res.data || res.data.ok === false) {
      setError(res.error?.message ?? 'Could not load phone questionnaire status.');
      return;
    }
    setCanApprove(res.data.canApprove === true);
    setAddressableCount(res.data.addressableCount ?? 0);
    setForms(res.data.forms ?? []);
    setWorkItems(res.data.workItems ?? []);
  }, [audience, nonprofitId]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const handleStage = async () => {
    if (!nonprofitId) return;
    setSubmitting(true);
    setError(null);
    setFeedback(null);
    const res = await phoneQuestionnairesApi.stageDispatch({
      nonprofitId,
      audience,
      ...(selectedFormId ? { formId: selectedFormId } : { prompt }),
    });
    setSubmitting(false);
    if (res.error || !res.data || !res.data.ok) {
      setError(res.error?.message ?? res.data?.error ?? 'Could not stage questionnaire dispatch.');
      return;
    }
    setFeedback(
      `Staged "${res.data.formTitle ?? 'Questionnaire'}" for ${res.data.recipientCount ?? 0} ${audience}. Approve below to send Question 1.`,
    );
    await loadStatus();
  };

  const handleApprove = async (workItemId: string) => {
    if (!nonprofitId) return;
    setApprovingId(workItemId);
    setError(null);
    setFeedback(null);
    const res = await phoneQuestionnairesApi.approveAndSend({ nonprofitId, workItemId });
    setApprovingId(null);
    if (res.error || !res.data || !res.data.ok) {
      setError(res.error?.message ?? res.data?.error ?? 'Could not send Question 1.');
      return;
    }
    setFeedback(
      `Sent Question 1: ${res.data.sentImessage ?? 0} over iMessage, ${res.data.sentSms ?? 0} over SMS.`,
    );
    await loadStatus();
  };

  const sourceOptions = [
    { value: '', label: 'Describe questions in plain language' },
    ...forms.map((form) => ({
      value: form.id,
      label: `${form.title} (${form.questionCount} questions · ${form.responseCount} responses)`,
    })),
  ];

  return (
    <section
      aria-label="Phone and Voice Questionnaire Dispatch"
      style={{
        background: 'var(--ml-glass-surface-bg, #fff)',
        borderRadius: '14px',
        border: '1px solid rgba(0,0,0,0.06)',
        padding: '1.5rem',
        fontFamily: FONT,
        display: 'flex',
        flexDirection: 'column',
        gap: '1rem',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '0.5rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <MessageSquare size={18} color="var(--ml-accent-volunteers, #7c3aed)" />
          <h4
            style={{
              margin: 0,
              fontSize: '0.95rem',
              fontWeight: 800,
              color: 'var(--ml-color-text-primary, #1a1a1a)',
              fontFamily: FONT,
            }}
          >
            1-by-1 Phone &amp; Voice Questionnaires
          </h4>
        </div>
        <span
          style={{
            fontSize: '0.75rem',
            fontWeight: 600,
            color: 'var(--ml-color-text-muted, #666)',
          }}
        >
          {loading ? 'Checking phones...' : `${addressableCount} opted-in ${audience} reachable`}
        </span>
      </div>

      <p
        style={{
          margin: 0,
          fontSize: '0.82rem',
          color: 'var(--ml-color-text-muted, #666)',
          lineHeight: 1.5,
        }}
      >
        Phil texts questions one at a time over iMessage (with SMS fallback) or accepts one spoken
        voice note in 7 languages, confirms before saving, and syncs confirmed answers to profiles.
      </p>

      <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '0.3rem',
            fontSize: '0.75rem',
            fontWeight: 700,
            color: 'var(--ml-color-text-muted, #555)',
            minWidth: '170px',
          }}
        >
          <span>Audience</span>
          <CustomSelect
            aria-label="Questionnaire audience"
            value={audience}
            options={AUDIENCE_OPTIONS}
            onChange={(e) => setAudience(e.target.value as PhoneQuestionnaireAudience)}
          />
        </div>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '0.3rem',
            fontSize: '0.75rem',
            fontWeight: 700,
            color: 'var(--ml-color-text-muted, #555)',
            flex: 1,
            minWidth: '220px',
          }}
        >
          <span>Questionnaire Source</span>
          <CustomSelect
            aria-label="Questionnaire source"
            value={selectedFormId}
            options={sourceOptions}
            onChange={(e) => setSelectedFormId(e.target.value)}
          />
        </div>
      </div>

      {!selectedFormId && (
        <label
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '0.3rem',
            fontSize: '0.75rem',
            fontWeight: 700,
            color: 'var(--ml-color-text-muted, #555)',
          }}
        >
          Questions for Phil to ask
          <textarea
            aria-label="Questions for Phil to ask"
            rows={2}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            style={{
              padding: '0.6rem 0.75rem',
              borderRadius: '8px',
              border: '1px solid rgba(0,0,0,0.08)',
              background: 'rgba(0,0,0,0.02)',
              color: 'var(--ml-color-text-primary, #1a1a1a)',
              fontSize: '0.82rem',
              fontFamily: FONT,
              resize: 'vertical',
            }}
          />
        </label>
      )}

      <div>
        <button
          type="button"
          disabled={!nonprofitId || submitting || (!selectedFormId && !prompt.trim())}
          onClick={() => void handleStage()}
          style={{
            padding: '0.55rem 1rem',
            borderRadius: '9px',
            border: 'none',
            background: 'var(--ml-accent-volunteers, #7c3aed)',
            color: '#fff',
            fontSize: '0.8rem',
            fontWeight: 700,
            cursor: nonprofitId && !submitting ? 'pointer' : 'not-allowed',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.4rem',
            fontFamily: FONT,
          }}
        >
          <ShieldCheck size={14} />
          {submitting ? 'Staging...' : 'Stage Cohort Questionnaire for Approval'}
        </button>
      </div>

      {error && <SurfaceState state="error" message={error} retry={() => void loadStatus()} />}

      {feedback && (
        <div
          role="status"
          style={{
            padding: '0.65rem 0.85rem',
            borderRadius: '8px',
            background: 'rgba(16,185,129,0.08)',
            color: 'var(--ml-color-success, #10b981)',
            fontSize: '0.8rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
          }}
        >
          <CheckCircle2 size={15} />
          <span>{feedback}</span>
        </div>
      )}

      <PhoneQuestionnaireWorkItemList
        loading={loading}
        workItems={workItems}
        canApprove={canApprove}
        approvingId={approvingId}
        onApprove={(id) => void handleApprove(id)}
      />
    </section>
  );
};

export default PhoneQuestionnaireDispatchCard;
