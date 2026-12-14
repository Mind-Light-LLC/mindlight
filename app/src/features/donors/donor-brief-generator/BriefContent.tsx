import React from 'react';
import { Printer, Sparkles, Heart, Target, MessageSquare, Copy, Check } from 'lucide-react';
import { colors, typography } from '@styles/tokens';
import { DONORS_ACCENT } from '../donorsAccent';
import { DONOR_WORKSPACE_TOKENS } from '../donorWorkspaceTokens';
import { BriefSection, TalkingPoint } from './BriefSection';
import { BriefStats, WealthIndicator } from './BriefStats';
import { SuggestedAsk } from './SuggestedAsk';

interface BriefContentProps {
  briefData;
  aiEnhanced: boolean;
  copied: boolean;
  onCopy: () => void;
  onPrint: () => void;
}

export const BriefContent = ({
  briefData,
  aiEnhanced,
  copied,
  onCopy,
  onPrint,
}: BriefContentProps) => (
  <>
    {/* Brief Header */}
    <div
      style={{
        background: 'var(--ml-color-surface-card, #fff)',
        borderRadius: '20px',
        padding: '1.5rem 2rem',
        border: `1px solid ${DONOR_WORKSPACE_TOKENS.borderSubtle}`,
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
      }}
    >
      <div>
        <div
          style={{
            fontSize: '0.6rem',
            fontWeight: '700',
            color: 'var(--ml-color-text-muted, #888)',
            textTransform: 'uppercase',
            letterSpacing: '1px',
            marginBottom: '0.3rem',
          }}
        >
          DONOR INTELLIGENCE BRIEF
        </div>
        <h3
          style={{
            margin: 0,
            fontSize: '1.4rem',
            fontWeight: typography.bold,
            letterSpacing: '-0.5px',
          }}
        >
          {briefData.donor.name || briefData.donor.email}
        </h3>
        <div
          style={{ fontSize: '0.7rem', color: DONOR_WORKSPACE_TOKENS.faint, marginTop: '0.2rem' }}
        >
          Generated {new Date(briefData.generatedAt).toLocaleString()}
          {aiEnhanced && (
            <span
              style={{
                marginLeft: '0.5rem',
                color: colors.gold,
                fontWeight: '700',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.2rem',
                verticalAlign: 'middle',
              }}
            >
              <Sparkles size={11} /> AI Enhanced
            </span>
          )}
        </div>
      </div>
      <div style={{ display: 'flex', gap: '0.4rem' }}>
        <button
          onClick={onCopy}
          style={{
            padding: '0.5rem 0.8rem',
            borderRadius: '8px',
            border: `1px solid ${DONOR_WORKSPACE_TOKENS.borderSubtle}`,
            background: 'var(--ml-color-surface-card, #fff)',
            cursor: 'pointer',
            fontSize: '0.7rem',
            fontWeight: '700',
            color: copied ? DONOR_WORKSPACE_TOKENS.success : DONOR_WORKSPACE_TOKENS.muted,
            display: 'flex',
            alignItems: 'center',
            gap: '0.3rem',
          }}
        >
          {copied ? <Check size={12} /> : <Copy size={12} />}
          {copied ? 'Copied!' : 'Copy'}
        </button>
        <button
          onClick={onPrint}
          style={{
            padding: '0.5rem 0.8rem',
            borderRadius: '8px',
            border: `1px solid ${DONOR_WORKSPACE_TOKENS.borderSubtle}`,
            background: 'var(--ml-color-surface-card, #fff)',
            cursor: 'pointer',
            fontSize: '0.7rem',
            fontWeight: '700',
            color: 'var(--ml-color-text-muted, #666)',
            display: 'flex',
            alignItems: 'center',
            gap: '0.3rem',
          }}
        >
          <Printer size={12} /> Print
        </button>
      </div>
    </div>

    {/* Stats Row */}
    <BriefStats briefData={briefData} />

    {/* The suggested ask, with the evidence that produced it directly under it.
        This is the ONLY surface that shows the number: a human reads a brief
        before a meeting and can weigh the basis, which nobody can do with a
        figure merged into a mass email. */}
    <SuggestedAsk suggestion={briefData.askSuggestion ?? null} />

    {/* Two-column: Talking Points + Insights */}
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))',
        gap: '1rem',
      }}
    >
      <BriefSection title="Talking Points" icon={MessageSquare} color={DONORS_ACCENT}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          {briefData.talkingPoints.map((tp, i) => (
            <TalkingPoint key={i} text={tp.text} type={tp.type} />
          ))}
        </div>
      </BriefSection>

      <BriefSection title="Giving Summary Insights" icon={Heart} color={DONORS_ACCENT}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          {briefData.affinity.insights.map((insight, i) => (
            <div
              key={i}
              style={{
                padding: '0.5rem 0.75rem',
                background: DONOR_WORKSPACE_TOKENS.inkWash,
                borderRadius: '8px',
                fontSize: '0.8rem',
                color: DONOR_WORKSPACE_TOKENS.muted,
                lineHeight: '1.5',
              }}
            >
              {insight}
            </div>
          ))}
          {briefData.affinity.insights.length === 0 && (
            <div style={{ fontSize: '0.8rem', color: DONOR_WORKSPACE_TOKENS.faint }}>
              No specific insights generated
            </div>
          )}
        </div>
      </BriefSection>
    </div>

    {/* Meeting Script */}
    <BriefSection title="Suggested Meeting Script" icon={Target} color={DONORS_ACCENT}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        <div>
          <div
            style={{
              fontSize: '0.65rem',
              fontWeight: '700',
              color: DONORS_ACCENT,
              textTransform: 'uppercase',
              marginBottom: '0.3rem',
            }}
          >
            Opening
          </div>
          <p
            style={{
              margin: 0,
              fontSize: '0.85rem',
              color: DONOR_WORKSPACE_TOKENS.ink,
              lineHeight: '1.6',
              fontStyle: 'italic',
            }}
          >
            &quot;{briefData.meetingOpener}&quot;
          </p>
        </div>
        <div>
          <div
            style={{
              fontSize: '0.65rem',
              fontWeight: '700',
              color: DONORS_ACCENT,
              textTransform: 'uppercase',
              marginBottom: '0.3rem',
            }}
          >
            Closing / Ask
          </div>
          <p
            style={{
              margin: 0,
              fontSize: '0.85rem',
              color: DONOR_WORKSPACE_TOKENS.ink,
              lineHeight: '1.6',
              fontStyle: 'italic',
            }}
          >
            &quot;{briefData.closingLine}&quot;
          </p>
        </div>
      </div>
    </BriefSection>

    {/* AI Enhancement (if available). Gold: Phil material (two-actor contract). */}
    {briefData.aiInsight && (
      <BriefSection title="Phil AI Enhancement" icon={Sparkles} color={colors.gold}>
        <div
          style={{
            fontSize: '0.85rem',
            color: DONOR_WORKSPACE_TOKENS.ink,
            lineHeight: '1.7',
            whiteSpace: 'pre-wrap',
          }}
        >
          {briefData.aiInsight}
        </div>
      </BriefSection>
    )}

    {/* Wealth Indicator */}
    <WealthIndicator briefData={briefData} />
  </>
);
