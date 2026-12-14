import React, { useMemo, useState } from 'react';
import { Mail } from 'lucide-react';
import { assistantActions } from '@api';
import { GlassCard, SkeletonRow } from '@components/ui/glass';
import { pushDraftToSidePortal } from '../donor-attention/donorSidePortalBridge';
import { DONOR_WORKSPACE_TOKENS as T } from '../donorWorkspaceTokens';
import { DONORS_ACCENT } from '../donorsAccent';
import { AudienceStep } from './AudienceStep';
import { MailerQueuedReceipt, MessageStep } from './MessageStep';
import { ReviewStep } from './ReviewStep';
import {
  buildMessages,
  draftProblems,
  resolveRecipients,
  MAILER_MAX_RECIPIENTS,
} from './mailerModel';
import {
  audienceLabelOf,
  donorsForAudience,
  useMailerData,
  type MailerAudience,
} from './useMailerData';

interface MailersViewProps {
  donations: unknown[];
  nonprofitId?: string;
  /** Jump to Sent & Pending after a mailer is queued. */
  onGoToActivity?: () => void;
}

// eslint-disable-next-line no-restricted-syntax -- Phil mailer draft helper loads only when the operator clicks Draft with Phil or Open in Side Workspace
const loadMailerDraftHelper = () => import('./mailerDraftHelper');

const stepTitleStyle: React.CSSProperties = {
  margin: '0 0 0.9rem',
  fontSize: '0.95rem',
  fontWeight: 800,
  color: T.ink,
  display: 'flex',
  alignItems: 'center',
  gap: '0.5rem',
};

function StepCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <GlassCard accent={DONORS_ACCENT} padding="1.4rem 1.6rem">
      <h3 style={stepTitleStyle}>{title}</h3>
      {children}
    </GlassCard>
  );
}

const MailersView = ({ donations, nonprofitId, onGoToActivity }: MailersViewProps) => {
  const { donors, loading, segments, buckets, fiscalYearStartMonth } = useMailerData(
    nonprofitId,
    donations,
  );

  const [audience, setAudience] = useState<MailerAudience | null>(null);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [draftingWithPhil, setDraftingWithPhil] = useState(false);
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const [queueing, setQueueing] = useState(false);
  const [queuedMessage, setQueuedMessage] = useState('');
  const [error, setError] = useState('');

  const { eligible, excluded } = useMemo(() => {
    if (!audience) return { eligible: [], excluded: [] };
    return resolveRecipients(
      donorsForAudience(audience, donors, buckets, { fiscalYearStartMonth }),
    );
  }, [audience, donors, buckets, fiscalYearStartMonth]);

  const recipients = useMemo(
    () => eligible.filter((d) => !removed.has((d.email || '').trim().toLowerCase())),
    [eligible, removed],
  );

  const problems = useMemo(
    () => (audience ? draftProblems(recipients, subject, body) : []),
    [audience, recipients, subject, body],
  );

  const toggleRecipient = (email: string) => {
    setRemoved((prev) => {
      const next = new Set(prev);
      if (next.has(email)) next.delete(email);
      else next.add(email);
      return next;
    });
  };

  const selectAudience = (next: MailerAudience) => {
    setAudience(next);
    setRemoved(new Set());
    setQueuedMessage('');
    setError('');
  };

  const handleDraftWithPhil = async () => {
    if (!audience || draftingWithPhil) return;
    setDraftingWithPhil(true);
    try {
      const { buildMailerSidePortalPayload, draftMailerWithPhil } = await loadMailerDraftHelper();
      const drafted = await draftMailerWithPhil({
        nonprofitId,
        audience,
        recipients,
        currentSubject: subject,
        onDelta: (partialBody) => setBody(partialBody),
      });
      setSubject(drafted.subject);
      setBody(drafted.body);
      pushDraftToSidePortal(
        buildMailerSidePortalPayload({
          audience,
          recipients,
          subject: drafted.subject,
          body: drafted.body,
        }),
        { openPortal: false },
      );
    } finally {
      setDraftingWithPhil(false);
    }
  };

  const handleOpenInSidePortal = async () => {
    if (!audience) return;
    const { buildMailerSidePortalPayload } = await loadMailerDraftHelper();
    pushDraftToSidePortal(buildMailerSidePortalPayload({ audience, recipients, subject, body }), {
      openPortal: true,
      closeModal: true,
    });
  };

  const queueMailer = async () => {
    if (!nonprofitId || !audience) return;
    setQueueing(true);
    setError('');
    try {
      const label = audienceLabelOf(audience);
      const messages = buildMessages(recipients, subject, body);
      const result = await assistantActions.execute(
        'mailer-send',
        {
          title: `Mailer to ${label} (${messages.length} recipients)`,
          audienceLabel: label,
          subject: subject.trim(),
          messages,
        },
        nonprofitId,
        { assistantKey: 'mailer' },
      );
      if (result.success) {
        setQueuedMessage(
          `Queued for approval: ${messages.length} ${messages.length === 1 ? 'note' : 'notes'} to ${label}.`,
        );
      } else {
        setError(result.message);
      }
    } catch {
      setError('Could not queue the mailer. Try again.');
    } finally {
      setQueueing(false);
    }
  };

  if (loading && donors.length === 0) {
    return (
      <GlassCard accent={DONORS_ACCENT} padding="1.5rem 1.75rem">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
          {Array.from({ length: 3 }, (_, i) => (
            <SkeletonRow key={i} aria-label="Loading mailer" />
          ))}
        </div>
      </GlassCard>
    );
  }

  if (queuedMessage) {
    return (
      <MailerQueuedReceipt
        queuedMessage={queuedMessage}
        onGoToActivity={onGoToActivity}
        onReset={() => {
          setQueuedMessage('');
          setAudience(null);
          setSubject('');
          setBody('');
          setRemoved(new Set());
        }}
      />
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <GlassCard accent={DONORS_ACCENT} padding="1.1rem 1.6rem">
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.5rem',
            fontSize: '0.82rem',
            fontWeight: 600,
            color: T.muted,
          }}
        >
          <Mail size={15} color={T.accent} />
          One message, personalized per donor, reviewed name-by-name, then approved before anything
          sends. Up to {MAILER_MAX_RECIPIENTS} recipients per mailer.
        </span>
      </GlassCard>

      <StepCard title="1 · Who is this for?">
        <AudienceStep
          donors={donors}
          segments={segments}
          buckets={buckets}
          fiscalYearStartMonth={fiscalYearStartMonth}
          selected={audience}
          onSelect={selectAudience}
        />
      </StepCard>

      {audience && (
        <StepCard title="2 · Write the message">
          <MessageStep
            subject={subject}
            body={body}
            onSubjectChange={setSubject}
            onBodyChange={setBody}
            sampleDonor={recipients[0] ?? null}
            draftingWithPhil={draftingWithPhil}
            onDraftWithPhil={() => void handleDraftWithPhil()}
            onOpenInSidePortal={handleOpenInSidePortal}
          />
        </StepCard>
      )}

      {audience && (subject.trim() || body.trim()) && (
        <StepCard title="3 · Review every note, then queue">
          <ReviewStep
            eligible={eligible}
            excluded={excluded}
            removed={removed}
            onToggleRecipient={toggleRecipient}
            subject={subject}
            body={body}
            problems={problems}
            queueing={queueing}
            onQueue={queueMailer}
          />
          {error && (
            <p
              style={{
                margin: '0.6rem 0 0',
                fontSize: '0.76rem',
                fontWeight: 600,
                color: T.danger,
              }}
            >
              {error}
            </p>
          )}
        </StepCard>
      )}
    </div>
  );
};

export default MailersView;
