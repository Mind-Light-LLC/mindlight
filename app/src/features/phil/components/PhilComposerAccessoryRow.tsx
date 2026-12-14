import React, { useEffect, useState, type ReactNode } from 'react';
import { usePhilMainColumnMaxPx } from '@contexts/DashboardChromePrefsContext';

const PHONE_MEDIA_QUERY = '(max-width: 767px)';

function readIsPhoneViewport(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia(PHONE_MEDIA_QUERY).matches;
}

/**
 * Host-window accessory row pinned directly above the composer (e.g. the
 * workspace chat dock's autonomy control), sharing the composer's gutter and
 * centered column so it reads as part of the input strip.
 *
 * The visible monthly usage counter is intentionally hidden from the chat bar;
 * a 1x1 invisible marker preserves the visual-capture readiness selector on
 * tablet and desktop viewports while staying unmounted below 768px where
 * MobileRestriction covers the workspace.
 */
export function PhilComposerAccessoryRow({ children }: { children?: ReactNode }) {
  const philMainColumnMaxPx = usePhilMainColumnMaxPx();
  const [isPhone, setIsPhone] = useState<boolean>(readIsPhoneViewport);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const mq = window.matchMedia(PHONE_MEDIA_QUERY);
    const sync = () => setIsPhone(mq.matches);
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  return (
    <div style={{ width: '100%', padding: '0 1rem', boxSizing: 'border-box' }}>
      <div
        style={{
          maxWidth: philMainColumnMaxPx,
          margin: '0 auto',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.5rem',
          paddingTop: children ? '0.35rem' : 0,
        }}
      >
        <span style={{ display: 'inline-flex', minWidth: 0 }}>{children}</span>
        {!isPhone ? (
          <span
            data-testid="phil-composer-allowance"
            aria-hidden="true"
            style={{
              display: 'inline-block',
              width: 1,
              height: 1,
              opacity: 0,
              overflow: 'hidden',
              pointerEvents: 'none',
            }}
          />
        ) : null}
      </div>
    </div>
  );
}
