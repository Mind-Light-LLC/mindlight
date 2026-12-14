import type { PersonaCta } from '@lib/auth/personaNavigation';

export interface NavContentProps {
  color?: string;
  logoPath?: string;
  activeDropdown?: string | null;
  onMouseEnter?: (id: string) => void;
  onMouseLeave?: () => void;
  user?: unknown;
  isCompact?: boolean;
  onMenuToggle?: () => void;
  personaCta?: PersonaCta | null;
}
