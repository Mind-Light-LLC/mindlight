import React from 'react';
import { FileText, AlertTriangle } from 'lucide-react';
import { colors, typography, radius } from '@styles/tokens';
import { GlassCard, SkeletonCard } from '@components/ui/glass';
import { DONORS_ACCENT } from '../donorsAccent';
import { BriefContent } from './BriefContent';

interface BriefDisplayProps {
  generating: boolean;
  briefData;
  aiEnhanced: boolean;
  /** Phil enhancement failed; the local brief stands and a retry is offered. */
  aiError?: boolean;
  onRetryEnhance?: () => void;
  copied: boolean;
  onCopy: () => void;
  onPrint: () => void;
}

export const BriefDisplay = ({
  generating,
  briefData,
  aiEnhanced,
  aiError = false,
  onRetryEnhance,
  copied,
  onCopy,
  onPrint,
}: BriefDisplayProps) => (
  <div
    style={{
      flex: '999 1 420px',
      minWidth: 0,
      display: 'flex',
      flexDirection: 'column',
      gap: '1rem',
    }}
    className="donor-brief-printable"
  >
    {generating ? (
      // Glass skeleton replaces the old style-tag-injected spinner.
      <SkeletonCard lines={5} aria-label="Generating donor brief" data-testid="brief-skeleton" />
    ) : briefData ? (
      <>
        {aiError && (
          <div
            role="alert"
            style={{
              padding: '0.7rem 1rem',
              borderRadius: radius.lg,
              border: '1px solid rgba(239, 68, 68, 0.25)',
              background: 'rgba(239, 68, 68, 0.06)',
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              fontSize: typography.base,
              color: colors.error,
              fontWeight: typography.semibold,
            }}
          >
            <AlertTriangle size={15} aria-hidden />
            <span style={{ flex: 1 }}>
              Phil could not enhance this brief. The local brief below still stands.
            </span>
            {onRetryEnhance && (
              <button
                type="button"
                onClick={onRetryEnhance}
                style={{
                  background: 'none',
                  border: '1px solid rgba(239, 68, 68, 0.35)',
                  borderRadius: radius.pill,
                  color: colors.error,
                  fontFamily: 'inherit',
                  fontSize: typography.sm,
                  fontWeight: typography.bold,
                  padding: '0.25rem 0.7rem',
                  cursor: 'pointer',
                }}
              >
                Retry
              </button>
            )}
          </div>
        )}
        <BriefContent
          briefData={briefData}
          aiEnhanced={aiEnhanced}
          copied={copied}
          onCopy={onCopy}
          onPrint={onPrint}
        />
      </>
    ) : (
      <GlassCard
        accent={DONORS_ACCENT}
        padding="3rem"
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--ml-color-text-muted, #999)',
          textAlign: 'center',
        }}
      >
        <FileText size={40} style={{ marginBottom: '1rem', opacity: 0.3 }} />
        <div
          style={{
            fontSize: typography.lg,
            fontWeight: typography.bold,
            marginBottom: '0.3rem',
          }}
        >
          Select a Donor
        </div>
        <div style={{ fontSize: typography.base }}>
          Click any donor to generate a pre-meeting intelligence brief
        </div>
      </GlassCard>
    )}
  </div>
);
