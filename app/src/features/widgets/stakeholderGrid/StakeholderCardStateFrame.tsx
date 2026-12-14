import React from 'react';
import { type StakeholderCardDefinition } from '@api';
import { SurfaceState, formatAsOf } from '@components/ui/SurfaceState';
import type { CardStale } from '../grid/CardFrame';
import { StaleNotice } from '../grid/stencils/StaleNotice';
import { resolveCardEmptyPosture } from './stakeholderRecordRows';
import type { StakeholderCardResolvedData } from './stakeholderCardProjections';
import gridStyles from './stakeholderGrid.module.css';
import inspStyles from './stakeholderInspector.module.css';
import paletteStyles from './stakeholderPalette.module.css';

const styles = { ...gridStyles, ...inspStyles, ...paletteStyles };

export type StakeholderCardVisualState =
  'loading' | 'error' | 'not-connected' | 'empty' | 'stale' | 'ready';

export function resolveCardStaleNotice(
  data: StakeholderCardResolvedData,
  latestRecordUpdatedAtIso?: string,
  onRefresh?: () => void,
): CardStale | undefined {
  if (
    data.isEmpty ||
    data.cardState === 'loading' ||
    data.cardState === 'error' ||
    data.cardState === 'not-connected' ||
    data.cardState === 'empty'
  ) {
    return undefined;
  }
  if (data.stale) return data.stale;
  if (!latestRecordUpdatedAtIso) return undefined;
  const latestMs = Date.parse(latestRecordUpdatedAtIso);
  const syncedMs = Date.parse(data.citation.syncedAtIso);
  if (Number.isFinite(latestMs) && Number.isFinite(syncedMs) && latestMs > syncedMs) {
    return {
      updated: formatAsOf(data.citation.syncedAtIso),
      refresh: onRefresh ?? data.onRetry,
    };
  }
  return undefined;
}

export function resolveStakeholderCardState(params: {
  readonly card: StakeholderCardDefinition;
  readonly data: StakeholderCardResolvedData;
  readonly connectionState?: 'connected' | 'not-connected' | 'not-recorded';
  readonly stale?: CardStale;
}): StakeholderCardVisualState {
  const { card, data, connectionState, stale } = params;
  if (data.cardState === 'loading') return 'loading';
  if (data.cardState === 'error') return 'error';
  if (data.cardState === 'not-connected') return 'not-connected';
  if (data.cardState === 'empty') return 'empty';
  if (data.isEmpty) {
    if (connectionState === 'not-connected') return 'not-connected';
    if (connectionState === 'not-recorded') return 'empty';
    return resolveCardEmptyPosture(card) === 'Not connected' ? 'not-connected' : 'empty';
  }
  if (stale) return 'stale';
  return 'ready';
}

export interface StakeholderCardStateFrameProps {
  readonly card: StakeholderCardDefinition;
  readonly data: StakeholderCardResolvedData;
  readonly visualState: StakeholderCardVisualState;
  readonly stale?: CardStale;
  readonly onRetry?: () => void;
  readonly children: React.ReactNode;
}

export function StakeholderCardStateFrame({
  card,
  data,
  visualState,
  stale,
  onRetry,
  children,
}: StakeholderCardStateFrameProps): React.ReactElement {
  if (visualState === 'loading') {
    return <SurfaceState state="loading" lines={2} label={`Loading ${card.title}`} />;
  }

  if (visualState === 'error') {
    return (
      <div role="alert" className={styles.errorDoor} data-testid={`error-door-${card.key}`}>
        <p className={styles.emptySentence}>
          {data.errorMessage ?? `${card.title} could not load. Nothing was changed.`}
        </p>
        <button
          type="button"
          className={styles.emptyActionBtn}
          data-testid={`error-retry-${card.key}`}
          onClick={onRetry ?? data.onRetry}
        >
          Try again
        </button>
      </div>
    );
  }

  if (visualState === 'not-connected' || visualState === 'empty') {
    const statusLabel = visualState === 'not-connected' ? 'Not connected' : 'Not recorded';
    return (
      <div className={styles.emptyDoor} data-testid={`empty-door-${card.key}`}>
        <span className={styles.honestEmptyLabel} data-testid={`empty-status-${card.key}`}>
          {statusLabel}
        </span>
        {visualState === 'not-connected' && data.notConnectedSource ? (
          <p className={styles.emptySentence} data-testid={`not-connected-source-${card.key}`}>
            {data.notConnectedSource}
          </p>
        ) : null}
        <h3 className={styles.emptyHeading}>{card.emptyState.heading}</h3>
        <p className={styles.emptySentence}>{card.emptyState.sentence}</p>
      </div>
    );
  }

  return (
    <>
      {stale ? <StaleNotice stale={stale} title={card.title} /> : null}
      {children}
    </>
  );
}
