import React, { useEffect, useState } from 'react';
import {
  getCsvPortProgress,
  subscribeCsvPortProgress,
  type CsvPortProgressEvent,
} from '../csvPortProgressStore';
import type { PhilConnectConfirmation } from './useConnectLauncher';

interface PortingCapsuleBannerProps {
  confirmation: PhilConnectConfirmation;
  onNavigateDestination: (modeKey: PhilConnectConfirmation['destination']['modeKey']) => void;
  onDismiss: () => void;
}

const CAPSULE_STYLE: React.CSSProperties = {
  position: 'absolute',
  bottom: '4.5rem',
  left: '50%',
  transform: 'translateX(-50%)',
  zIndex: 950,
  borderRadius: '9999px',
  display: 'inline-flex',
  alignItems: 'center',
  gap: '0.65rem',
  padding: '0.5rem 0.9rem',
  maxWidth: 'calc(100vw - 2rem)',
  background: 'var(--ml-color-surface-elevated)',
  color: 'var(--ml-color-text-primary)',
  border: '1px solid var(--ml-color-border-strong)',
  boxShadow: 'var(--ml-shadow-soft)',
  fontSize: '0.82rem',
  lineHeight: 1.35,
  fontVariantNumeric: 'tabular-nums',
};

const LINK_STYLE: React.CSSProperties = {
  color: 'var(--ml-color-accent-gold)',
  fontWeight: 700,
  textDecoration: 'underline',
  whiteSpace: 'nowrap',
};

const DISMISS_BTN_STYLE: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: '22px',
  height: '22px',
  padding: 0,
  borderRadius: '9999px',
  border: '1px solid var(--ml-color-border-strong)',
  background: 'transparent',
  color: 'var(--ml-color-text-muted)',
  fontSize: '0.9rem',
  fontWeight: 700,
  lineHeight: 1,
  cursor: 'pointer',
  flexShrink: 0,
};

export const PortingCapsuleBanner: React.FC<PortingCapsuleBannerProps> = ({
  confirmation,
  onNavigateDestination,
  onDismiss,
}) => {
  const [csvEvt, setCsvEvt] = useState<CsvPortProgressEvent | null>(() =>
    getCsvPortProgress(confirmation.provider),
  );

  useEffect(() => {
    setCsvEvt(getCsvPortProgress(confirmation.provider));
    return subscribeCsvPortProgress((_, all) => {
      setCsvEvt(all[confirmation.provider.trim().toLowerCase()] ?? null);
    });
  }, [confirmation.provider]);

  const isPorting = csvEvt ? csvEvt.status === 'running' : confirmation.status === 'queued';
  const providerName = csvEvt?.providerName ?? confirmation.providerName;
  const totalSynced = csvEvt ? csvEvt.rowsProcessed : confirmation.totalSynced;
  const totalSource = csvEvt ? csvEvt.totalRows : (confirmation.totalSource ?? 0);
  const sliceIndex = csvEvt ? csvEvt.sliceIndex : (confirmation.sliceIndex ?? null);
  const totalSlices = csvEvt ? csvEvt.totalSlices : (confirmation.estimatedSlices ?? null);
  const pct =
    totalSource > 0 ? Math.min(100, Math.max(0, Math.round((totalSynced / totalSource) * 100))) : 0;
  const isPreviewOnly =
    Boolean(csvEvt) && (csvEvt?.status === 'validated_preview_only' || csvEvt?.persisted === false);
  const confirmationBody = isPreviewOnly
    ? `${providerName} export validated against the canonical schema (preview only, no rows written yet).`
    : csvEvt && csvEvt.status === 'completed'
      ? `${providerName} connected. Synced ${totalSynced} records.`
      : csvEvt && csvEvt.status === 'failed'
        ? `${providerName} import paused (${csvEvt.errorMessage ?? 'batch failed'}).`
        : confirmation.message.replace(
            ` [${confirmation.destination.linkText}](${confirmation.destination.href})`,
            '',
          );
  const quarantinedCount = csvEvt ? csvEvt.quarantinedCount : (confirmation.quarantinedCount ?? 0);
  const quarantinedNote =
    !isPorting && quarantinedCount > 0 ? ` · ${quarantinedCount} flagged for review` : '';
  const sliceSuffix =
    isPorting && sliceIndex && totalSlices ? ` · Slice ${sliceIndex}/${totalSlices}` : '';
  const primaryText = isPorting
    ? totalSource > 0
      ? `Porting ${providerName} · ${totalSynced} / ${totalSource} (${pct}%)${sliceSuffix}`
      : `Porting ${providerName} · ${totalSynced} synced${sliceSuffix}`
    : `${confirmationBody}${quarantinedNote}`;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="phil-connect-confirmation"
      data-porting-status={confirmation.status}
      style={CAPSULE_STYLE}
    >
      <span>
        {primaryText}{' '}
        <a
          href={confirmation.destination.href}
          onClick={(e) => {
            e.preventDefault();
            onNavigateDestination(confirmation.destination.modeKey);
            onDismiss();
          }}
          style={LINK_STYLE}
        >
          {confirmation.destination.linkText}
        </a>
      </span>
      <button
        type="button"
        aria-label="Dismiss connection confirmation"
        onClick={onDismiss}
        style={DISMISS_BTN_STYLE}
      >
        {'×'}
      </button>
    </div>
  );
};
