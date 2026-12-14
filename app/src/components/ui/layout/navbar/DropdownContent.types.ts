export interface DropdownStyles {
  hoverBg?: string;
  accent?: string;
  subText?: string;
  text?: string;
}

export interface DropdownContentProps {
  styles: DropdownStyles;
  dashboardUrl?: string;
  isNonprofitAdmin?: boolean;
  onNavigate?: () => void;
  userCapabilities?: string[];
}
