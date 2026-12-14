import React from 'react';
import {
  Crown,
  HeartHandshake,
  Sun,
  Cloud,
  AlertTriangle,
  CircleCheck,
  Clock,
  Moon,
  Sprout,
  Gem,
  Flame,
  Repeat,
  CalendarClock,
  History,
  Circle,
  type LucideIcon,
} from 'lucide-react';

/**
 * Maps the kebab-case Lucide icon NAME strings that the donor surfaces emit
 * (affinityScoring TIERS / RISK_LEVELS and segment PRESETS) onto their
 * lucide-react components. The data stores names (not glyphs) so no emoji is
 * baked into it; this is the single place the donor UI resolves them.
 */
const ICONS: Record<string, LucideIcon> = {
  crown: Crown,
  'heart-handshake': HeartHandshake,
  sun: Sun,
  cloud: Cloud,
  'alert-triangle': AlertTriangle,
  'circle-check': CircleCheck,
  clock: Clock,
  moon: Moon,
  sprout: Sprout,
  gem: Gem,
  flame: Flame,
  repeat: Repeat,
  'calendar-clock': CalendarClock,
  history: History,
};

interface TierIconProps {
  name?: string;
  size?: number;
  color?: string;
  className?: string;
}

/** Render a tier / risk / preset icon by its Lucide name string. Falls back to a dot. */
export const TierIcon = ({ name, size = 14, color = '#888', className }: TierIconProps) => {
  const Icon = (name && ICONS[name]) || Circle;
  return <Icon size={size} color={color} className={className} />;
};
