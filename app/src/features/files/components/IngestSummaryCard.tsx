import React, { useCallback, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, FileText, X } from 'lucide-react';
import { applyDerivedFiling, type IngestSummary } from '@api';
import { DISCIPLINE_ACCENT } from '@lib/disciplines';
import { zIndex } from '@styles/tokens';
import {
  destinationLabel,
  filingLine,
  headline,
  provenanceLine,
  renameLine,
  wasRead,
} from './ingestCardCopy';
import { dispatchStageDocumentUpdates } from '../utils/stageDocumentUpdates';

/**
 * What we learned from a file you just uploaded, in the corner, while you are
 * still thinking about it.
 *
 * PLACEMENT. Portalled to `document.body` on `zIndex.workspaceDialog`, top right,
 * offset below the global toast column so the two stack rather than overlap.
 * Portalling is not optional: the workspace content column (`<main>`) is a
 * stacking context, so a z-index alone cannot escape it. That exact bug already
 * cost this feature area twice (see `FilesUploadModal` and `FilePreviewModal`).
 *
 * THEME. Colors come from `--ml-color-*` custom properties with light fallbacks,
 * the same pattern `FilePreviewModal` uses. Hardcoded literals are how the
 * Settings panels ended up as white rectangles at night, and an unstyled heading
 * inherits a global `h1..h6` rule that has no dark arm.
 *
 * That pattern is only safe while the property is DECLARED, and the surface here
 * was not. Reported 2026-08-25 as "we cannot see any of the text": this card read
 * `var(--ml-color-surface-raised, #ffffff)`, and `--ml-color-surface-raised` is
 * declared in no stylesheet in this repo. So the fallback was not the edge case,
 * it was the value: an opaque white card in every scene, carrying ink from
 * `--ml-color-text-primary`, which IS declared and resolves to #f1f5f9 in the
 * dark arms. Measured: #f1f5f9 on #ffffff is 1.10:1. The lines in MUTED were
 * 2.62:1, faint but legible, which is why it was reported as "some of the text is
 * missing" rather than "the card is blank" and why it took a screenshot to see.
 * On `--ml-color-surface-elevated` the same two are 15.22:1 and 6.35:1.
 *
 * `--ml-color-surface-elevated` is the replacement, and the reason is specificity
 * rather than taste. Verified 2026-08-25 by reading theme-contract.css: that
 * property is declared in the two scene arms and the warm-paper chrome and in NO
 * `data-theme` arm, so the scene arm is unopposed and it resolves to #241d12 in
 * the evening. `--ml-color-text-primary` IS declared at
 * `:root[data-theme='dark'][data-skin='default']`, which at 0,3,0 outranks the
 * scene arm's 0,2,0, so the ink resolves to #f1f5f9 there. DashboardFrame stamps
 * both (`data-ml-scene` on documentElement, and `setThemeMode` aligning
 * `data-theme` to the scene), so the pair lands dark-on-dark, light-on-light, and
 * light-on-light again outside the dashboard where neither is stamped.
 *
 * `--ml-color-surface-card` is the other candidate and is wrong HERE: it is
 * `rgba(244,240,228,0.05)` in the evening, which composites correctly over the
 * workspace ground but is very nearly transparent over `document.body`, and this
 * card is portaled.
 *
 * `npm run design:gate` now fails on a `var(--ml-*)` whose property nothing
 * declares, so this specific mistake cannot ship again silently.
 *
 * WHAT IT DOES NOT DO. It never applies anything on its own. The pipeline stored
 * a proposal; pressing the button here is what writes it, as the signed-in user,
 * under the ordinary update policy. Dismissing loses nothing: the file, its
 * filing and everything extracted are already saved and visible in Files.
 *
 * WHY NOT THE `Modal` PRIMITIVE, which `overlay/no-raw-fixed-overlay` asks for.
 * This is not an overlay. It is a passive live region (`role="status"`,
 * `aria-live="polite"`) with no backdrop, and the workspace stays fully
 * interactive behind it. `Modal` would dim the page, trap focus and close on
 * Escape, all of which are correct for a dialog and wrong for a notification
 * that must not interrupt what someone is typing. The two things that rule
 * actually protects, portalling out of the stacking context and layering from
 * the zIndex tokens, are both done above. Recorded in
 * `scripts/eslint/overlay-baseline.json` per the rule's own instruction, which
 * is the same treatment the global toast column carries.
 */

export interface IngestSummaryCardProps {
  summary: IngestSummary;
  onDismiss: (workspaceFileId: string) => void;
  /** Offset from the top, so several cards can stack. */
  offset: number;
}

const INK = 'var(--ml-color-text-primary, #1a1a17)';
const MUTED = 'var(--ml-color-text-muted, #6b6a64)';
const SURFACE = 'var(--ml-color-surface-elevated, #ffffff)';
const BORDER = 'var(--ml-color-border-subtle, rgba(26, 26, 23, 0.10))';
const BORDER_STRONG = 'var(--ml-color-border-strong, rgba(26, 26, 23, 0.16))';

/** Below the toast column (top: 1rem) so the two never sit on each other. */
const TOAST_LANE_PX = 88;
const CARD_GAP_PX = 12;

export function IngestSummaryCard({ summary, onDismiss, offset }: IngestSummaryCardProps) {
  const [applying, setApplying] = useState(false);
  const [applied, setApplied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const accent = summary.discipline ? DISCIPLINE_ACCENT[summary.discipline] : MUTED;
  const rename = renameLine(summary);
  const filing = filingLine(summary);
  const destination = destinationLabel(summary.discipline, summary.folder);

  const accept = useCallback(async () => {
    if (applying || applied) return;
    setApplying(true);
    setError(null);
    // ALWAYS destructure `error`: the api client resolves rather than throws, so
    // a bare await here would report a rejected write as success.
    const { error: writeError } = await applyDerivedFiling({
      workspaceFileId: summary.workspaceFileId,
      title: summary.title,
      discipline: summary.discipline,
      folder: summary.folder,
    });
    setApplying(false);
    if (writeError) {
      setError('That did not save. Try again from the Files window.');
      return;
    }
    setApplied(true);
  }, [applying, applied, summary]);

  if (typeof document === 'undefined') return null;

  // Nothing proposed and nothing read: one quiet line, no actions to take.
  const hasProposal = Boolean(summary.title || destination);
  const readable = wasRead(summary);
  const stageUpdates = () => {
    dispatchStageDocumentUpdates({
      workspaceFileId: summary.workspaceFileId,
      title: summary.title ?? summary.previousTitle,
      documentType: summary.documentType,
      discipline: summary.discipline,
    });
  };

  return createPortal(
    <div
      role="status"
      aria-live="polite"
      data-testid="ingest-summary-card"
      style={{
        position: 'fixed',
        top: TOAST_LANE_PX + offset,
        right: '1rem',
        zIndex: zIndex.workspaceDialog,
        width: 'min(360px, calc(100vw - 2rem))',
        background: SURFACE,
        border: `1px solid ${BORDER}`,
        borderLeft: `3px solid ${accent}`,
        borderRadius: 14,
        boxShadow: '0 14px 34px rgba(15, 23, 42, 0.14)',
        padding: '0.85rem 0.9rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.5rem',
        color: INK,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem' }}>
        <FileText size={16} color={accent} aria-hidden style={{ flexShrink: 0, marginTop: 2 }} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={{ margin: 0, fontSize: '0.72rem', color: MUTED, letterSpacing: '0.02em' }}>
            {headline(summary)}
          </p>
          {summary.title ? (
            <p
              data-testid="ingest-title"
              style={{ margin: '0.15rem 0 0', fontSize: '0.94rem', fontWeight: 700, color: INK }}
            >
              {summary.title}
            </p>
          ) : null}
          {rename ? (
            <p style={{ margin: '0.1rem 0 0', fontSize: '0.72rem', color: MUTED }}>{rename}</p>
          ) : null}
        </div>
        <button
          type="button"
          aria-label="Dismiss"
          onClick={() => onDismiss(summary.workspaceFileId)}
          style={{
            background: 'transparent',
            border: 'none',
            color: MUTED,
            cursor: 'pointer',
            padding: 2,
            lineHeight: 0,
          }}
        >
          <X size={15} aria-hidden />
        </button>
      </div>

      {summary.summary ? (
        <p style={{ margin: 0, fontSize: '0.8rem', lineHeight: 1.45, color: INK }}>
          {summary.summary}
        </p>
      ) : null}

      {filing ? (
        <p style={{ margin: 0, fontSize: '0.78rem', color: MUTED }}>
          {filing}
          {summary.documentType ? ` (${summary.documentType})` : ''}
        </p>
      ) : null}

      {summary.facts.length > 0 ? (
        <ul
          data-testid="ingest-facts"
          style={{ margin: 0, paddingLeft: '0.9rem', display: 'grid', gap: '0.2rem' }}
        >
          {summary.facts.slice(0, 3).map((fact) => (
            <li key={fact.evidenceQuote} style={{ fontSize: '0.78rem', color: INK }}>
              {fact.fact}
              <span style={{ display: 'block', fontSize: '0.7rem', color: MUTED }}>
                &ldquo;{fact.evidenceQuote}&rdquo;
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      {/* Always present, always last. What actually happened to the bytes. */}
      <p
        data-testid="ingest-provenance"
        style={{ margin: 0, fontSize: '0.7rem', color: MUTED, fontStyle: 'italic' }}
      >
        {provenanceLine(summary)}
      </p>

      {error ? (
        <p role="alert" style={{ margin: 0, fontSize: '0.72rem', color: '#b91c1c' }}>
          {error}
        </p>
      ) : null}

      {readable ? (
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '0.4rem',
            justifyContent: 'flex-end',
            alignItems: 'center',
          }}
        >
          <button
            type="button"
            onClick={stageUpdates}
            style={{
              padding: '0.35rem 0.7rem',
              borderRadius: 999,
              border: `1px solid ${BORDER_STRONG}`,
              background: 'transparent',
              color: INK,
              fontWeight: 700,
              fontSize: '0.75rem',
              cursor: 'pointer',
            }}
          >
            Stage workspace updates
          </button>
          {hasProposal ? (
            applied ? (
              <span
                data-testid="ingest-applied"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  fontSize: '0.75rem',
                  color: MUTED,
                }}
              >
                <Check size={13} aria-hidden /> Saved
              </span>
            ) : (
              <button
                type="button"
                onClick={() => void accept()}
                disabled={applying}
                style={{
                  padding: '0.35rem 0.7rem',
                  borderRadius: 999,
                  border: 'none',
                  background: accent,
                  color: '#fff',
                  fontWeight: 700,
                  fontSize: '0.75rem',
                  cursor: applying ? 'wait' : 'pointer',
                }}
              >
                {applying ? 'Saving...' : destination ? 'Use this' : 'Rename'}
              </button>
            )
          ) : null}
        </div>
      ) : null}
    </div>,
    document.body,
  );
}

/** Stack the queue, newest at the top. */
export function IngestSummaryStack({
  summaries,
  onDismiss,
}: {
  summaries: IngestSummary[];
  onDismiss: (workspaceFileId: string) => void;
}) {
  return (
    <>
      {summaries.map((summary, i) => (
        <IngestSummaryCard
          key={summary.workspaceFileId}
          summary={summary}
          onDismiss={onDismiss}
          // Approximate stacking. Cards vary in height, so this trades exact
          // alignment for not measuring the DOM on every render.
          offset={i * (170 + CARD_GAP_PX)}
        />
      ))}
    </>
  );
}
