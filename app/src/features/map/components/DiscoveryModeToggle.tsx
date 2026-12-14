import { CalendarDays, Compass } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import styles from '../DiscoveryMap.module.css';
import type { DiscoveryMapMode2 } from '../types';

interface DiscoveryModeToggleProps {
  mode: DiscoveryMapMode2;
  onChange: (mode: DiscoveryMapMode2) => void;
}

const TABS: Array<{
  id: DiscoveryMapMode2;
  labelKey: string;
  icon: typeof Compass;
}> = [
  { id: 'discover', labelKey: 'mode.discover', icon: Compass },
  { id: 'events', labelKey: 'mode.events', icon: CalendarDays },
];

/**
 * Bottom-center mode toggle — a single source of truth for the two top-level discovery
 * postures: browsing organizations, or surfacing events.
 *
 * Watch was removed 2026-07-30. Three tabs meant a third of this control opened a film
 * overlay over a largely empty partner list. Two populated modes is a real choice. The
 * video-story filter survives in the sidebar preferences.
 */
export function DiscoveryModeToggle({ mode, onChange }: DiscoveryModeToggleProps) {
  const { t } = useTranslation('mapChrome');
  return (
    <div
      className={`${styles.modeToggle} discoveryGlassPanel discoveryGlassPill`}
      aria-label={t('mode.aria')}
    >
      {TABS.map(({ id, labelKey, icon: Icon }) => {
        const active = mode === id;
        return (
          <button
            key={id}
            type="button"
            className={active ? styles.modeActive : ''}
            aria-pressed={active}
            onClick={() => onChange(id)}
          >
            <Icon size={13} />
            {t(labelKey)}
          </button>
        );
      })}
    </div>
  );
}
