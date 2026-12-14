import { LayoutDashboard, type LucideIcon } from 'lucide-react';
import { NAV_ITEMS } from '@features/phil';

/** Resolve the sidebar workspace icon for a dashboard tab id. */
export function resolveWorkspaceTabIcon(tabId: string): LucideIcon {
  return NAV_ITEMS.find((item) => item.id === tabId)?.icon ?? LayoutDashboard;
}
