import { Globe2, Map as MapIcon, MapPin, Navigation } from 'lucide-react';
import { useState } from 'react';
import CustomSelect from '@components/ui/CustomSelect';
import styles from '../DiscoveryMap.module.css';
import { US_STATE_CENTERS } from '../utils/usStateCenters';
import type { DiscoveryDensityTier } from '../types';
import type { UserGeoLocation } from '../hooks/useUserGeoLocation';

interface DiscoveryZoomDialProps {
  tier: DiscoveryDensityTier;
  onSelect: (tier: DiscoveryDensityTier) => Promise<void> | void;
  geo: UserGeoLocation;
}

const TIERS: Array<{ id: DiscoveryDensityTier; label: string; icon: typeof Globe2 }> = [
  { id: 'local', label: 'Local', icon: MapPin },
  { id: 'regional', label: 'Regional', icon: Navigation },
  { id: 'national', label: 'National', icon: MapIcon },
  { id: 'global', label: 'Global', icon: Globe2 },
];

/**
 * Phase 9 — geographic zoom dial. Picks the user's preferred density tier and triggers a
 * map fly-to via the `onSelect` handler in the shell. When the user picks a tier that needs
 * their location and we don't have it yet, the dial surfaces the manual state-picker per the
 * user's chosen fallback strategy (instead of silently degrading to a default).
 */
export function DiscoveryZoomDial({ tier, onSelect, geo }: DiscoveryZoomDialProps) {
  const [showStatePicker, setShowStatePicker] = useState(false);

  const handleClick = async (next: DiscoveryDensityTier) => {
    const needsLocation = next === 'local' || next === 'regional';
    if (needsLocation && !geo.coords) {
      const result = await geo.request();
      if (result === 'denied' || result === 'idle') {
        setShowStatePicker(true);
        return;
      }
    }
    setShowStatePicker(false);
    await onSelect(next);
  };

  return (
    <div className={styles.zoomDial} aria-label="Geographic zoom level">
      <div className={styles.zoomDialButtons} role="group">
        {TIERS.map(({ id, label, icon: Icon }) => {
          const active = tier === id;
          return (
            <button
              key={id}
              type="button"
              className={
                active ? `${styles.zoomDialButton} ${styles.zoomDialActive}` : styles.zoomDialButton
              }
              aria-pressed={active}
              onClick={() => void handleClick(id)}
            >
              <Icon size={12} />
              {label}
            </button>
          );
        })}
      </div>

      {showStatePicker ? (
        <label className={styles.zoomDialStatePicker}>
          <span>Pick your state</span>
          <CustomSelect
            variant="inline"
            defaultValue=""
            aria-label="Pick your state"
            /*
             * The ONE skin key this call site keeps, and it is not decoration.
             *
             * `inline` paints its text with `--ml-color-text-primary`, which is
             * only dark-safe inside DashboardFrame — that is the single place
             * setting `data-theme="dark"`. The zoom dial lives on `/map`, which
             * is public and therefore always the light arm, so the token
             * resolves to near-black `#111827` and lands on this panel's
             * `rgba(10, 10, 10, 0.88)` glass. The state name became unreadable.
             *
             * `font: 'inherit'` picks up the dial's uppercase label scale from
             * `.zoomDialStatePicker`; the `font` shorthand carries no color, so
             * the ink has to be named separately.
             */
            style={{
              font: 'inherit',
              color: 'var(--ml-media-ink-on-dark)',
              minWidth: 'unset',
            }}
            onChange={(event) => {
              const code = event.target.value;
              if (!code) return;
              const match = US_STATE_CENTERS.find((s) => s.code === code);
              if (!match) return;
              geo.setManual(match.center);
              void onSelect(tier === 'global' || tier === 'national' ? 'regional' : tier);
              setShowStatePicker(false);
            }}
          >
            <option value="" disabled>
              Choose…
            </option>
            {US_STATE_CENTERS.map((state) => (
              <option key={state.code} value={state.code}>
                {state.name}
              </option>
            ))}
          </CustomSelect>
        </label>
      ) : null}

      {geo.source === 'manual' ? (
        <p className={styles.zoomDialHint}>
          Centered on your region.{' '}
          <button type="button" className={styles.zoomDialReset} onClick={() => geo.reset()}>
            Change
          </button>
        </p>
      ) : null}
    </div>
  );
}
