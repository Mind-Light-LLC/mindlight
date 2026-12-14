import { useEffect, useRef } from 'react';
import type { MutableRefObject } from 'react';
import type mapboxgl from 'mapbox-gl';
import { useTranslation } from 'react-i18next';
import styles from '../DiscoveryMap.module.css';
import type { DiscoveryNonprofit } from '../types';
import {
  createMarkerHoverCardController,
  type MarkerHoverCardController,
  type MarkerHoverCardLabels,
} from '../utils/markerHoverCard';

export interface UseMarkerHoverCardParams {
  mapRef: MutableRefObject<mapboxgl.Map | null>;
  /** Off for passive presentations (homepage hero backdrop). */
  enabled: boolean;
  onSelect: (id: string) => void;
  onOpenFullPage?: (nonprofit: DiscoveryNonprofit) => void;
}

/**
 * Owns the singleton hover info card for map pins. The controller is created
 * once per canvas (pins bind to it as they mount) and torn down with it.
 * Callbacks and i18n labels flow through refs so the imperative marker
 * listeners never capture stale values.
 */
export function useMarkerHoverCard({
  mapRef,
  enabled,
  onSelect,
  onOpenFullPage,
}: UseMarkerHoverCardParams): MarkerHoverCardController | undefined {
  const { t } = useTranslation('mapChrome');
  const labelsRef = useRef<MarkerHoverCardLabels>({ verified: '', clickToView: '' });
  labelsRef.current = {
    verified: t('hoverCard.verified'),
    clickToView: t('hoverCard.clickToView'),
  };
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const onOpenFullPageRef = useRef(onOpenFullPage);
  onOpenFullPageRef.current = onOpenFullPage;

  // Created during render (pure closure work — the card DOM mounts lazily on
  // first show) so the controller exists before the first marker mounts.
  const controllerRef = useRef<MarkerHoverCardController | null>(null);
  if (enabled && !controllerRef.current) {
    controllerRef.current = createMarkerHoverCardController({
      getContainer: () => mapRef.current?.getContainer() ?? null,
      getLabels: () => labelsRef.current,
      styles: {
        card: styles.markerHoverCard,
        visible: styles.markerHoverCardVisible,
        name: styles.markerHoverCardName,
        metaRow: styles.markerHoverCardMeta,
        category: styles.markerHoverCardCategory,
        place: styles.markerHoverCardPlace,
        verified: styles.markerHoverCardVerified,
        cta: styles.markerHoverCardCta,
      },
      onSelect: (id) => onSelectRef.current(id),
      onOpenFullPage: (nonprofit) => onOpenFullPageRef.current?.(nonprofit),
    });
  }

  useEffect(
    () => () => {
      // destroy() removes the card and resets; bound markers revive it on the
      // next hover, which keeps StrictMode's mount/unmount/mount cycle safe.
      controllerRef.current?.destroy();
    },
    [],
  );

  return enabled ? (controllerRef.current ?? undefined) : undefined;
}
