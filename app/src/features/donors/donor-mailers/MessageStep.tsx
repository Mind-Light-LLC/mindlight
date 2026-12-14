import React from 'react';
import { CheckCircle2, PanelRightOpen, Sparkles } from 'lucide-react';
import { colors } from '@styles/tokens';
import { GlassCard } from '@components/ui/glass';
import {
  AdaptiveIntentPanel,
  ADAPTIVE_CREATION_PRESETS,
  synthesizeDonorEmailDraft,
} from '@features/creation-studio';
import { DONORS_ACCENT } from '../donorsAccent';
import { DONOR_WORKSPACE_TOKENS as T } from '../donorWorkspaceTokens';
import { MERGE_FIELDS, renderMergeFields, type MailerDonor } from './mailerModel';

export function MailerQueuedReceipt({
  queuedMessage,
  onGoToActivity,
  onReset,
}: {
  queuedMessage: string;
  onGoToActivity?: () => void;
  onReset: () => void;
}) {
  return (
    <GlassCard accent={DONORS_ACCENT} padding="1.5rem 1.75rem">
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.45rem',
            fontSize: '0.95rem',
            fontWeight: 800,
            color: T.success,
          }}
        >
          <CheckCircle2 size={17} /> {queuedMessage}
        </span>
        <span style={{ fontSize: '0.8rem', fontWeight: 600, color: T.muted }}>
          Nothing has been sent. An approver runs it from Outreach &gt; Sent &amp; Pending, and
          every note goes out from noreply@mindlight.studio.
        </span>
        <div style={{ display: 'flex', gap: '0.6rem' }}>
          {onGoToActivity && (
            <button
              type="button"
              onClick={onGoToActivity}
              style={{
                padding: '0.45rem 0.85rem',
                borderRadius: '10px',
                fontSize: '0.78rem',
                fontWeight: 800,
                color: T.accent,
                background: T.accentSoft,
                border: '1px solid rgba(219, 39, 119, 0.22)',
                cursor: 'pointer',
              }}
            >
              Review in Sent &amp; Pending
            </button>
          )}
          <button
            type="button"
            onClick={onReset}
            style={{
              padding: '0.45rem 0.85rem',
              borderRadius: '10px',
              fontSize: '0.78rem',
              fontWeight: 700,
              color: T.muted,
              background: 'transparent',
              border: `1px solid ${T.borderSubtle}`,
              cursor: 'pointer',
            }}
          >
            Start another mailer
          </button>
        </div>
      </div>
    </GlassCard>
  );
}

export interface MessageStepProps {
  subject: string;
  body: string;
  onSubjectChange: (value: string) => void;
  onBodyChange: (value: string) => void;
  /** First reachable recipient, for the live preview. Null hides the preview. */
  sampleDonor: MailerDonor | null;
  /** True while Phil is streaming a draft into the composer. */
  draftingWithPhil?: boolean;
  /** Streams or generates a grounded merge-field outreach draft for the selected audience. */
  onDraftWithPhil?: () => void;
  /** Pushes the current audience mailer into the right-hand Side Workspace. */
  onOpenInSidePortal?: () => void;
}

const PHIL_GOLD_SOFT_BORDER = 'rgba(212, 175, 55, 0.32)';

const fieldLabelStyle: React.CSSProperties = {
  fontSize: '0.72rem',
  fontWeight: 800,
  color: T.muted,
  textTransform: 'uppercase',
  letterSpacing: '0.4px',
};

const inputStyle: React.CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  fontSize: '0.9rem',
  fontWeight: 500,
  color: T.ink,
  background: T.card,
  border: `1px solid ${T.borderSubtle}`,
  borderRadius: '10px',
  padding: '0.55rem 0.7rem',
  fontFamily: 'inherit',
  outline: 'none',
};

const philAssistButtonStyle: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '0.35rem',
  padding: '0.4rem 0.75rem',
  borderRadius: '999px',
  border: `1px solid ${PHIL_GOLD_SOFT_BORDER}`,
  background: T.card,
  color: T.gold,
  fontSize: '0.75rem',
  fontWeight: 800,
  cursor: 'pointer',
};

/**
 * Step 2: one message for the whole audience, personalized per donor with
 * merge fields. Offers Phil live drafting and Side Workspace handoff so the
 * team never faces an unassisted blank composer.
 */
export function MessageStep({
  subject,
  body,
  onSubjectChange,
  onBodyChange,
  sampleDonor,
  draftingWithPhil = false,
  onDraftWithPhil,
  onOpenInSidePortal,
}: MessageStepProps) {
  const [emailChoice, setEmailChoice] = React.useState(
    ADAPTIVE_CREATION_PRESETS.donor_email.defaultChoiceId,
  );
  const [emailProvenance, setEmailProvenance] = React.useState<string | null>(null);

  const handleAdaptiveDraft = () => {
    if (onDraftWithPhil) {
      onDraftWithPhil();
      return;
    }
    const drafted = synthesizeDonorEmailDraft(emailChoice);
    onSubjectChange(drafted.subject);
    onBodyChange(drafted.body);
    setEmailProvenance(drafted.provenance);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
      <AdaptiveIntentPanel
        domain="donor_email"
        accent={DONORS_ACCENT}
        selectedChoiceId={emailChoice}
        onSelectChoice={setEmailChoice}
        onDraftWithPhil={handleAdaptiveDraft}
        drafting={draftingWithPhil}
        provenance={emailProvenance}
      />
      {(onDraftWithPhil || onOpenInSidePortal) && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.5rem',
            padding: '0.55rem 0.75rem',
            borderRadius: '10px',
            background: T.goldSoft,
            border: `1px solid ${PHIL_GOLD_SOFT_BORDER}`,
          }}
        >
          <span style={{ fontSize: '0.76rem', fontWeight: 700, color: T.ink }}>
            Draft a personalized merge-field note from your giving history, or open the full Side
            Workspace.
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
            {onDraftWithPhil && (
              <button
                type="button"
                onClick={onDraftWithPhil}
                disabled={draftingWithPhil}
                data-testid="mailer-draft-with-phil"
                style={{ ...philAssistButtonStyle, opacity: draftingWithPhil ? 0.7 : 1 }}
              >
                <Sparkles size={13} color={colors.gold} />{' '}
                {draftingWithPhil ? 'Phil is drafting...' : 'Draft with Phil'}
              </button>
            )}
            {onOpenInSidePortal && (
              <button
                type="button"
                onClick={onOpenInSidePortal}
                data-testid="mailer-open-side-portal"
                style={philAssistButtonStyle}
              >
                <PanelRightOpen size={13} /> Open in Side Workspace
              </button>
            )}
          </div>
        </div>
      )}

      <label style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
        <span style={fieldLabelStyle}>Subject</span>
        <input
          type="text"
          value={subject}
          onChange={(e) => onSubjectChange(e.target.value)}
          placeholder="Thank you, {{first_name}}"
          style={inputStyle}
        />
      </label>

      <label style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
        <span style={fieldLabelStyle}>Message</span>
        <textarea
          value={body}
          onChange={(e) => onBodyChange(e.target.value)}
          rows={7}
          placeholder={
            'Dear {{first_name}},\n\nYour support means the world to us...\n\nWith gratitude,'
          }
          style={{ ...inputStyle, lineHeight: 1.6, resize: 'vertical' }}
        />
      </label>

      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.35rem' }}>
        <span style={{ fontSize: '0.72rem', fontWeight: 700, color: T.faint }}>Insert:</span>
        {MERGE_FIELDS.map((field) => (
          <button
            key={field.token}
            type="button"
            onClick={() => onBodyChange(body ? `${body}${field.token}` : field.token)}
            title={`Adds ${field.token} to the message`}
            style={{
              fontSize: '0.72rem',
              fontWeight: 700,
              color: T.accent,
              background: T.accentSoft,
              border: '1px solid rgba(219, 39, 119, 0.22)',
              borderRadius: '6px',
              padding: '0.15rem 0.55rem',
              cursor: 'pointer',
            }}
          >
            {field.label}
          </button>
        ))}
      </div>

      {sampleDonor && (subject.trim() || body.trim()) && (
        <div
          style={{
            padding: '0.75rem 0.9rem',
            borderRadius: '11px',
            background: T.bgSurface,
            border: `1px solid ${T.borderSubtle}`,
            display: 'flex',
            flexDirection: 'column',
            gap: '0.35rem',
          }}
        >
          <span style={{ fontSize: '0.68rem', fontWeight: 800, color: T.faint }}>
            PREVIEW · as {sampleDonor.name || sampleDonor.email} will read it
          </span>
          {subject.trim() && (
            <span style={{ fontSize: '0.85rem', fontWeight: 800, color: T.ink }}>
              {renderMergeFields(subject, sampleDonor)}
            </span>
          )}
          {body.trim() && (
            <p
              style={{
                margin: 0,
                fontSize: '0.85rem',
                fontWeight: 500,
                color: T.ink,
                lineHeight: 1.55,
                whiteSpace: 'pre-wrap',
              }}
            >
              {renderMergeFields(body, sampleDonor)}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
