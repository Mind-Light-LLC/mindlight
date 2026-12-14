import {
  BookOpen,
  CalendarDays,
  ClipboardList,
  Clock,
  HeartHandshake,
  Hourglass,
  Landmark,
  LayoutGrid,
  ListChecks,
  Package,
  TrendingUp,
  Truck,
  UserPlus,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import type { PackCardIconId } from './packModel';

export const PACK_CARD_ICONS: Readonly<Record<PackCardIconId, LucideIcon>> = {
  hourglass: Hourglass,
  'calendar-days': CalendarDays,
  'trending-up': TrendingUp,
  clock: Clock,
  users: Users,
  'user-plus': UserPlus,
  'list-checks': ListChecks,
  wallet: Wallet,
  landmark: Landmark,
  'clipboard-list': ClipboardList,
  package: Package,
  truck: Truck,
  'heart-handshake': HeartHandshake,
  'book-open': BookOpen,
  'layout-grid': LayoutGrid,
};

export function packCardIcon(id: PackCardIconId): LucideIcon {
  return PACK_CARD_ICONS[id];
}
