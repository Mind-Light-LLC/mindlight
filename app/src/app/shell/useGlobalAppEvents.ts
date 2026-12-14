import { useCallback, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { StakeholderPrincipalKind } from '@api/domains/stakeholderPrincipals';
import { STAKEHOLDER_PRINCIPAL_KIND_EVENT } from '@contexts/StakeholderPrincipalContext';
import { captureAttribution, setAnalyticsConsent, trackEvent } from '@lib/monitoring';
import { resolveDelegatedClickAction } from '@lib/monitoringActions';
import { COOKIE_CONSENT_EVENT } from '@lib/cookieConsent';
import { QUERY_KEYS } from '@hooks/useNonprofits';
import { playSound, type SoundType } from '@/lib/sound/soundEngine';

// Maps a toast type onto its UI sound. `permission` reuses the error chime.
const TOAST_SOUNDS: Record<string, SoundType> = {
  success: 'success',
  error: 'error',
  warning: 'warning',
  info: 'info',
  permission: 'error',
};

// receipt-door: exempt -- this is the LISTENER the raw show-toast dispatches feed, not a producer; it retires with the last dispatch (receipt:gate)
const SHOW_TOAST = 'show-toast' as const;
const BYPASS_MOBILE = 'bypass-mobile-restriction' as const;
const INVALIDATE_NONPROFITS = 'invalidate-nonprofits' as const;

type ToastState = { message: string; type: string; isOpen: boolean };

type ShowToastDetail = { message: string; type?: string };

function isShowToastDetail(d: unknown): d is ShowToastDetail {
  return (
    typeof d === 'object' &&
    d !== null &&
    'message' in d &&
    typeof (d as { message: unknown }).message === 'string'
  );
}

/**
 * Window event bridges + one-shot attribution. Keeps `AppContent` free of ad-hoc listeners.
 */
export function useGlobalAppEvents() {
  const queryClient = useQueryClient();
  const [isMobileBypassed, setIsMobileBypassed] = useState(false);
  const [activePrincipalKind, setActivePrincipalKind] = useState<StakeholderPrincipalKind | null>(
    null,
  );
  const [toast, setToast] = useState<ToastState>({ message: '', type: 'info', isOpen: false });

  useEffect(() => {
    captureAttribution();
  }, []);

  // Delegated click listener for curated `[data-ml-action]` slugs and built-in
  // static workspace rail anchors. Never reads DOM text or dynamic attributes.
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      const hit = resolveDelegatedClickAction(e.target);
      if (!hit) return;
      trackEvent('ui_action_clicked', {
        ml_action: hit.action,
        ...(hit.surface ? { surface: hit.surface } : {}),
        route: window.location.pathname,
      });
    };
    document.addEventListener('click', onDocClick, { passive: true });
    return () => {
      document.removeEventListener('click', onDocClick);
    };
  }, []);

  // Live-apply analytics consent: when the visitor changes cookie preferences,
  // opt PostHog in or out without requiring a reload.
  useEffect(() => {
    const onConsent = (e: Event) => {
      const detail = (e as CustomEvent<{ analytics?: boolean }>).detail;
      setAnalyticsConsent(Boolean(detail?.analytics));
    };
    window.addEventListener(COOKIE_CONSENT_EVENT, onConsent as EventListener);
    return () => {
      window.removeEventListener(COOKIE_CONSENT_EVENT, onConsent as EventListener);
    };
  }, []);

  useEffect(() => {
    const onBypass = () => setIsMobileBypassed(true);
    const onPrincipalKind = (e: Event) => {
      const detail = (e as CustomEvent<{ principalKind?: StakeholderPrincipalKind | null }>).detail;
      setActivePrincipalKind(detail?.principalKind ?? null);
    };
    const onInvalidate = () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.nonprofits });
    };
    window.addEventListener(BYPASS_MOBILE, onBypass);
    window.addEventListener(STAKEHOLDER_PRINCIPAL_KIND_EVENT, onPrincipalKind as EventListener);
    window.addEventListener(INVALIDATE_NONPROFITS, onInvalidate);
    return () => {
      window.removeEventListener(BYPASS_MOBILE, onBypass);
      window.removeEventListener(
        STAKEHOLDER_PRINCIPAL_KIND_EVENT,
        onPrincipalKind as EventListener,
      );
      window.removeEventListener(INVALIDATE_NONPROFITS, onInvalidate);
    };
  }, [queryClient]);

  useEffect(() => {
    const onToast = (e: Event) => {
      const ce = e as CustomEvent<unknown>;
      const detail = ce.detail;
      if (!isShowToastDetail(detail)) return;
      const type = detail.type ?? 'info';
      playSound(TOAST_SOUNDS[type] ?? 'info');
      setToast({
        message: detail.message,
        type,
        isOpen: true,
      });
    };
    window.addEventListener(SHOW_TOAST, onToast as EventListener);
    return () => {
      window.removeEventListener(SHOW_TOAST, onToast as EventListener);
    };
  }, []);

  const closeToast = useCallback(() => {
    setToast((prev) => ({ ...prev, isOpen: false }));
  }, []);

  return { isMobileBypassed, activePrincipalKind, toast, closeToast };
}
