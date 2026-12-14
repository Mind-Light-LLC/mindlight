/**
 * Compact Artifact Governance, Citation Seal, Lifecycle Review, Checkpoint,
 * and Pin-as-Live-Card bar for SidePortalLiveDraftView. Uses semantic
 * `--ml-color-*` tokens so both Morning and Evening scenes pass contrast checks.
 * No em dashes.
 */
import React, { useState } from 'react';
import { BookmarkCheck, CheckCircle2, LayoutGrid, RefreshCw, ShieldAlert } from 'lucide-react';
import { liveDraftChipBtnStyle } from './SidePortalLiveDraftEditorFields';
import { sidePortalStyles } from './sidePortalStyles';
import {
  SIDE_PORTAL_CARD_COMMAND_EVENT,
  type SidePortalArtifactLifecycle,
  type SidePortalCitationSeal,
} from './sidePortalTypes';

export interface SidePortalArtifactGovernanceBarProps {
  draftTitle: string;
  subject: string;
  citationSeal: SidePortalCitationSeal;
  versionNumber: number;
  lifecycleState: SidePortalArtifactLifecycle;
  isStreaming: boolean;
  onResealWithPhil: () => void;
  onSelectLifecycle: (nextState: SidePortalArtifactLifecycle) => void;
  onSaveCheckpoint: () => void;
}

const LIFECYCLE_PILLS: ReadonlyArray<{
  key: 'draft' | 'in_review' | 'approved';
  label: string;
}> = [
  { key: 'draft', label: 'Draft' },
  { key: 'in_review', label: 'In review' },
  { key: 'approved', label: 'Approved' },
];

export function SidePortalArtifactGovernanceBar({
  draftTitle,
  subject,
  citationSeal,
  versionNumber,
  lifecycleState,
  isStreaming,
  onResealWithPhil,
  onSelectLifecycle,
  onSaveCheckpoint,
}: SidePortalArtifactGovernanceBarProps) {
  const [pinnedNotice, setPinnedNotice] = useState(false);

  const handlePinAsLiveCard = () => {
    if (typeof window !== 'undefined') {
      const effectiveSubject = subject.trim() || draftTitle;
      window.dispatchEvent(
        new CustomEvent(SIDE_PORTAL_CARD_COMMAND_EVENT, {
          detail: {
            action: 'create',
            title: draftTitle,
            prompt: `Track ${draftTitle}: ${effectiveSubject}`,
          },
        }),
      );
    }
    setPinnedNotice(true);
  };

  return (
    <div
      data-testid="side-portal-governance-bar"
      style={{
        ...sidePortalStyles.sectionCard,
        padding: '10px 12px',
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
      }}
    >
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '6px',
        }}
      >
        <span data-testid="side-portal-citation-seal" style={sealPillStyle(citationSeal)}>
          {citationSeal === 'verified' ? (
            <>
              <CheckCircle2 size={12} aria-hidden="true" />
              <span>{`Citations verified (v${versionNumber})`}</span>
            </>
          ) : citationSeal === 'edited_after_citation' ? (
            <>
              <ShieldAlert size={12} aria-hidden="true" />
              <span>Edited after citation - re-verify figures</span>
            </>
          ) : (
            <span>Draft</span>
          )}
        </span>

        {citationSeal === 'edited_after_citation' ? (
          <button
            type="button"
            data-testid="side-portal-reseal-btn"
            disabled={isStreaming}
            onClick={onResealWithPhil}
            style={{ ...liveDraftChipBtnStyle, fontWeight: 700, opacity: isStreaming ? 0.65 : 1 }}
          >
            <RefreshCw size={11} aria-hidden="true" />
            <span>Re-seal with Phil</span>
          </button>
        ) : null}
      </div>

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '6px',
        }}
      >
        <div
          role="group"
          aria-label="Artifact lifecycle stage"
          style={{ display: 'inline-flex', flexWrap: 'wrap', gap: '4px' }}
        >
          {LIFECYCLE_PILLS.map((pill) => {
            const active = lifecycleState === pill.key;
            return (
              <button
                key={pill.key}
                type="button"
                data-testid={`side-portal-lifecycle-${pill.key}`}
                aria-pressed={active}
                onClick={() => onSelectLifecycle(pill.key)}
                style={lifecyclePillStyle(active)}
              >
                {pill.label}
              </button>
            );
          })}
        </div>

        <div style={{ display: 'inline-flex', flexWrap: 'wrap', gap: '6px' }}>
          <button
            type="button"
            data-testid="side-portal-save-checkpoint"
            onClick={onSaveCheckpoint}
            style={liveDraftChipBtnStyle}
          >
            <BookmarkCheck size={12} aria-hidden="true" />
            <span>{`Save checkpoint (v${versionNumber})`}</span>
          </button>

          <button
            type="button"
            data-testid="side-portal-pin-live-card"
            onClick={handlePinAsLiveCard}
            style={liveDraftChipBtnStyle}
          >
            <LayoutGrid size={12} aria-hidden="true" />
            <span>Pin as Live Card</span>
          </button>
        </div>
      </div>

      {pinnedNotice ? (
        <div
          role="status"
          data-testid="side-portal-pin-card-status"
          style={{ fontSize: '11.5px', fontWeight: 600, color: 'var(--ml-color-text-muted)' }}
        >
          Pinned to workspace card grid
        </div>
      ) : null}
    </div>
  );
}

function sealPillStyle(seal: SidePortalCitationSeal): React.CSSProperties {
  return {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '5px',
    padding: '3px 9px',
    borderRadius: '999px',
    border:
      seal === 'edited_after_citation'
        ? '1px solid var(--ml-color-accent-gold)'
        : '1px solid var(--ml-color-border-subtle)',
    background: 'var(--ml-color-bg-elevated)',
    color:
      seal === 'edited_after_citation'
        ? 'var(--ml-color-danger-ink)'
        : 'var(--ml-color-text-primary)',
    fontSize: '11px',
    fontWeight: 700,
  };
}

function lifecyclePillStyle(active: boolean): React.CSSProperties {
  return {
    minHeight: '26px',
    padding: '2px 9px',
    borderRadius: '999px',
    border: active
      ? '1px solid var(--ml-color-text-primary)'
      : '1px solid var(--ml-color-border-subtle)',
    background: active ? 'var(--ml-color-bg-elevated)' : 'transparent',
    color: active ? 'var(--ml-color-text-primary)' : 'var(--ml-color-text-muted)',
    fontSize: '11px',
    fontWeight: active ? 800 : 600,
    cursor: 'pointer',
  };
}
