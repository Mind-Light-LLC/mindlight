/**
 * Dismissible starter recommendation chip bar rendered above a custom workspace grid.
 * Offers one-click placement of additional organization-relevant cards plus a direct
 * door to draft a custom card with Phil.
 */
import { useEffect, useState } from 'react';
import { Plus, Sparkles, X } from 'lucide-react';
import type { RecommendedWorkspaceCard } from './customWorkspaceStarterCards';

const DISMISSED_PREFIX = 'ml_custom_ws_rec_dismissed_v1:';

function readDismissed(scopeKey: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(`${DISMISSED_PREFIX}${scopeKey}`) === '1';
  } catch {
    return false;
  }
}

export interface CustomWorkspaceRecommendedStripProps {
  scopeKey: string;
  workspaceLabel: string;
  recommendations: readonly RecommendedWorkspaceCard[];
  placedKeys: ReadonlySet<string>;
  onAddCard: (key: string) => void;
  onDraftWithPhil: () => void;
}

export function CustomWorkspaceRecommendedStrip({
  scopeKey,
  workspaceLabel,
  recommendations,
  placedKeys,
  onAddCard,
  onDraftWithPhil,
}: CustomWorkspaceRecommendedStripProps) {
  const [dismissed, setDismissed] = useState(() => readDismissed(scopeKey));

  useEffect(() => {
    setDismissed(readDismissed(scopeKey));
  }, [scopeKey]);

  const available = recommendations.filter((rec) => !placedKeys.has(rec.key));
  if (dismissed || available.length === 0) return null;

  const dismiss = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(`${DISMISSED_PREFIX}${scopeKey}`, '1');
    } catch {
      /* ignore */
    }
  };

  return (
    <section
      aria-label={`Recommended cards for ${workspaceLabel}`}
      data-testid="custom-ws-recommended-strip"
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: '8px',
        margin: '0 24px 8px',
        padding: '10px 14px',
        borderRadius: '14px',
        border: '1px solid var(--ml-color-border-subtle, rgba(24, 24, 27, 0.1))',
        background:
          'color-mix(in srgb, var(--wg-accent, #0d9488) 7%, var(--ml-color-surface-card, #ffffff))',
      }}
    >
      <span
        style={{
          fontSize: '0.75rem',
          fontWeight: 700,
          color: 'var(--ml-color-text-primary, #09090b)',
          marginRight: '4px',
        }}
      >
        Recommended for {workspaceLabel}:
      </span>
      {available.map((rec) => (
        <button
          key={rec.key}
          type="button"
          title={rec.reason}
          data-testid={`custom-ws-rec-add-${rec.key}`}
          onClick={() => onAddCard(rec.key)}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
            minHeight: '30px',
            padding: '4px 11px',
            borderRadius: '999px',
            border: '1px solid color-mix(in srgb, var(--wg-accent, #0d9488) 38%, transparent)',
            background: 'var(--ml-color-surface-card, #ffffff)',
            color: 'var(--ml-color-text-primary, #09090b)',
            fontSize: '0.75rem',
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          <Plus size={13} aria-hidden="true" />
          <span>{rec.title}</span>
        </button>
      ))}
      <button
        type="button"
        data-testid="custom-ws-rec-phil"
        onClick={onDraftWithPhil}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '5px',
          minHeight: '30px',
          padding: '4px 11px',
          borderRadius: '999px',
          border: '1px dashed var(--ml-color-border-strong, rgba(24, 24, 27, 0.2))',
          background: 'transparent',
          color: 'var(--ml-color-text-muted, #52525b)',
          fontSize: '0.75rem',
          fontWeight: 600,
          cursor: 'pointer',
        }}
      >
        <Sparkles size={13} aria-hidden="true" />
        <span>Draft with Phil</span>
      </button>
      <button
        type="button"
        aria-label="Dismiss recommended cards"
        title="Dismiss"
        data-testid="custom-ws-rec-dismiss"
        onClick={dismiss}
        style={{
          marginLeft: 'auto',
          display: 'inline-grid',
          placeItems: 'center',
          width: '28px',
          height: '28px',
          padding: 0,
          borderRadius: '999px',
          border: 0,
          background: 'transparent',
          color: 'var(--ml-color-text-muted, #52525b)',
          cursor: 'pointer',
        }}
      >
        <X size={14} aria-hidden="true" />
      </button>
    </section>
  );
}
