/**
 * The uploaded-document card in the Grants tab.
 *
 * After a NOFO lands, the tab stops showing a dashed dropzone and shows THIS:
 * the one document that was uploaded, how much of it was read, and a count of
 * everything pulled out of it. It is deliberately specific, because a silent
 * "parsed" with no numbers is how a partial extract passes for a complete one.
 */
import React from 'react';
import { FileText, CheckCircle2, AlertTriangle, X } from 'lucide-react';
import {
  GRANTS_ACCENT,
  GRANT_WORKSPACE_TOKENS as T,
  grantsGlass,
  URGENT,
} from '../grantWorkspaceTokens';
import { describeCoverageGap } from '../hooks/buildUploadedNofoDocument';
import type { UploadedNofoDocument } from '../../types/intake';

export interface NofoDocumentCardProps {
  document: UploadedNofoDocument;
  onOpenWorkspace: (applicationId: string) => void;
  /** Opens the file picker for a replacement upload. */
  onReplace: () => void;
  /** Dismisses the card and returns the tab to its upload state. */
  onDismiss: () => void;
  busy?: boolean;
}

function formatSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDeadline(iso: string | null): string | null {
  if (!iso) return null;
  // A bare YYYY-MM-DD parses as UTC midnight, which renders as the PREVIOUS day
  // west of Greenwich. A grant deadline shown a day early is worse than useless,
  // so build date-only values in local time.
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  const parsed = dateOnly
    ? new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3])).getTime()
    : Date.parse(iso);
  if (Number.isNaN(parsed)) return null;
  return new Date(parsed).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

interface ExtractStat {
  label: string;
  value: number;
}

function buildStats(document: UploadedNofoDocument): ExtractStat[] {
  const { extracted } = document;
  return [
    { label: 'Requirements', value: extracted.requirements },
    { label: 'Required documents', value: extracted.requiredDocuments },
    { label: 'Buried requirements', value: extracted.hiddenRequirements },
    { label: 'Narrative prompts', value: extracted.narrativePrompts },
    { label: 'Budget prompts', value: extracted.financialPrompts },
    { label: 'Questions for the funder', value: extracted.funderQuestions },
    { label: 'Timeline milestones', value: extracted.milestones },
    { label: 'Eligibility criteria', value: extracted.eligibilityCriteria },
  ].filter((stat) => stat.value > 0);
}

const statTileStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '0.1rem',
  padding: '0.5rem 0.65rem',
  borderRadius: '0.55rem',
  background: T.bgSurface,
  border: `1px solid ${T.borderSubtle}`,
  minWidth: '7.5rem',
};

const actionButtonStyle: React.CSSProperties = {
  padding: '0.42rem 0.85rem',
  borderRadius: '0.55rem',
  fontSize: '0.78rem',
  fontWeight: 700,
  cursor: 'pointer',
  fontFamily: T.font,
};

const NofoDocumentCard: React.FC<NofoDocumentCardProps> = ({
  document,
  onOpenWorkspace,
  onReplace,
  onDismiss,
  busy = false,
}) => {
  const stats = buildStats(document);
  const coverageGap = describeCoverageGap(document);
  const deadline = formatDeadline(document.deadline);
  const size = formatSize(document.sizeBytes);

  const pageLabel =
    document.pageCount > 0
      ? `${document.pageCount} page${document.pageCount === 1 ? '' : 's'}`
      : '';
  const metaLine = [pageLabel, size].filter(Boolean).join(' · ');

  return (
    <section
      aria-label="Uploaded NOFO"
      data-testid="nofo-document-card"
      style={{
        ...grantsGlass('surface'),
        borderRadius: '0.85rem',
        padding: '1rem 1.1rem',
        fontFamily: T.font,
        display: 'flex',
        flexDirection: 'column',
        gap: '0.75rem',
      }}
    >
      <header style={{ display: 'flex', alignItems: 'flex-start', gap: '0.7rem' }}>
        <span
          aria-hidden
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 36,
            height: 36,
            flexShrink: 0,
            borderRadius: '0.55rem',
            background: T.goldSoft,
          }}
        >
          <FileText size={19} color={GRANTS_ACCENT} />
        </span>

        <div style={{ flex: 1, minWidth: 0 }}>
          <p
            style={{
              margin: 0,
              fontSize: '0.7rem',
              fontWeight: 600,
              letterSpacing: '0.05em',
              textTransform: 'uppercase',
              color: T.muted,
            }}
          >
            1 document uploaded
          </p>
          <p
            title={document.fileName}
            style={{
              margin: '0.1rem 0 0',
              fontSize: '0.95rem',
              fontWeight: 700,
              color: T.ink,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {document.fileName}
          </p>
          <p style={{ margin: '0.15rem 0 0', fontSize: '0.78rem', color: T.muted }}>
            {[metaLine, document.grantTitle].filter(Boolean).join(' · ')}
          </p>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss uploaded document"
          style={{
            background: 'transparent',
            border: 'none',
            cursor: 'pointer',
            color: T.muted,
            padding: '0.15rem',
            lineHeight: 0,
          }}
        >
          <X size={16} aria-hidden />
        </button>
      </header>

      {document.isEligible !== null || document.eligibilityError ? (
        <p
          role="status"
          style={{
            margin: 0,
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
            fontSize: '0.8rem',
            fontWeight: 600,
            color:
              document.isEligible === false || document.eligibilityError
                ? URGENT
                : 'var(--ml-color-text-primary, #166534)',
          }}
        >
          {document.isEligible && !document.eligibilityError ? (
            <CheckCircle2 size={15} aria-hidden />
          ) : (
            <AlertTriangle size={15} aria-hidden />
          )}
          {document.eligibilityError
            ? 'Eligibility check did not finish. Review it in the workspace.'
            : document.isEligible
              ? `Eligible${document.extracted.eligibilityWarnings > 0 ? `, with ${document.extracted.eligibilityWarnings} warning${document.extracted.eligibilityWarnings === 1 ? '' : 's'} to review` : ' based on your organization profile'}`
              : 'Not clearly eligible. Review the warnings before you invest time.'}
        </p>
      ) : null}

      {stats.length > 0 ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
          {stats.map((stat) => (
            <div key={stat.label} style={statTileStyle}>
              <span
                style={{
                  fontSize: '1.05rem',
                  letterSpacing: '-0.015em',
                  fontWeight: 600,
                  color: T.ink,
                }}
              >
                {stat.value}
              </span>
              <span style={{ fontSize: '0.7rem', color: T.muted, fontWeight: 600 }}>
                {stat.label}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <p style={{ margin: 0, fontSize: '0.8rem', color: T.muted }}>
          Nothing structured came out of this document. Open the workspace and add the questions by
          hand, or upload a text-based export of the PDF.
        </p>
      )}

      {deadline ? (
        <p style={{ margin: 0, fontSize: '0.8rem', color: T.ink }}>
          Application deadline: <strong>{deadline}</strong>
        </p>
      ) : null}

      {coverageGap ? (
        <p
          role="status"
          style={{
            margin: 0,
            fontSize: '0.76rem',
            lineHeight: 1.45,
            color: T.ink,
            background: 'rgba(192, 57, 43, 0.08)',
            border: '1px solid rgba(192, 57, 43, 0.18)',
            borderRadius: '0.5rem',
            padding: '0.5rem 0.65rem',
          }}
        >
          {coverageGap}
        </p>
      ) : (
        <p style={{ margin: 0, fontSize: '0.76rem', color: T.muted }}>
          Read end to end{pageLabel ? `, all ${pageLabel}` : ''}.
        </p>
      )}

      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
        <button
          type="button"
          onClick={() => onOpenWorkspace(document.applicationId)}
          style={{
            ...actionButtonStyle,
            background: GRANTS_ACCENT,
            color: '#ffffff',
            border: `1px solid ${GRANTS_ACCENT}`,
          }}
        >
          Open the workspace
        </button>
        <button
          type="button"
          onClick={onReplace}
          disabled={busy}
          style={{
            ...actionButtonStyle,
            background: T.card,
            color: T.ink,
            border: `1px solid ${T.borderStrong}`,
            cursor: busy ? 'wait' : 'pointer',
          }}
        >
          Upload another
        </button>
      </div>
    </section>
  );
};

export default NofoDocumentCard;
