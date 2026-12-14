import type { LucideIcon } from 'lucide-react';
import { StatTile } from '@components/ui';

/**
 * Governance's tile. An adapter over the one StatTile, kept so this panel's call
 * sites keep their own vocabulary. It used to paint
 * `linear-gradient(180deg, ${accent}12, rgba(255,255,255,0.96))`, an opaque white
 * floor that ignored the theme entirely.
 */
export interface StatCardProps {
  icon: LucideIcon;
  label: string;
  value: string;
  detail: string;
  accent: string;
}

export const StatCard = ({ icon, label, value, detail, accent }: StatCardProps) => (
  <StatTile icon={icon} label={label} value={value} subValue={detail} accent={accent} />
);
