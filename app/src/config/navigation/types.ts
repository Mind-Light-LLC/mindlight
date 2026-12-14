export interface NavItem {
  label: string;
  to: string;
  id?: string;
  adminTo?: string;
  desc?: string;
  requiredCapability?: string;
  target?: string;
  rel?: string;
  accent?: boolean;
  href?: string;
  children?: NavItem[];
}

export interface FooterItem {
  label: string;
  to?: string;
  href?: string;
  adminTo?: string;
  requiredCapability?: string;
  target?: string;
  rel?: string;
  accent?: boolean;
}

export interface NavSection {
  title: string;
  items: NavItem[];
}

export interface NavDropdown {
  id: string;
  label: string;
  sections: NavSection[];
  preview?: {
    image: string;
    alt: string;
    caption: string;
    cta?: { label: string; to: string; adminTo?: string };
  };
}

export type NavDropdownMap = Record<string, NavDropdown>;
