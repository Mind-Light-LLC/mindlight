/**
 * Per-item look for the rich nav dropdowns' preview panel: icon, accent, and
 * the wireframe to draw. Keyed by NavDropdownChild ids across the Product,
 * Resources and Trust dropdowns; an id with no entry renders the panel with
 * no sketch.
 */
import {
  BookOpen,
  CircleHelp,
  Eye,
  FileText,
  Heart,
  History,
  Lock,
  Map as MapIcon,
  Palette,
  PenLine,
  ShieldCheck,
  Sparkles,
  Users,
  UsersRound,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { lazy, type ComponentType } from 'react';
import type { ArtProps } from './artTypes';

export interface PreviewSpec {
  icon: LucideIcon;
  /** Solid accent for shapes and the icon. */
  accent: string;
  /** Translucent accent for the icon tile and corner glow. */
  glow: string;
  Art: ComponentType<ArtProps>;
}

// The sketches load as their own chunks rather than riding the entry bundle:
// the navbar ships on every page, and a sketch only matters once a dropdown is
// showing. Labels, links and icons stay eager; NavItemPreview wraps the art in
// Suspense, so a not-yet-loaded sketch is just an empty panel for a moment.
type ArtModule = Record<string, ComponentType<ArtProps>>;
const lazyArt = (load: () => Promise<ArtModule>, name: string): ComponentType<ArtProps> =>
  // eslint-disable-next-line no-restricted-syntax -- lazy on purpose so the sketches stay out of the entry bundle the navbar rides on
  lazy(() => load().then((m) => ({ default: m[name] })));
// eslint-disable-next-line no-restricted-syntax -- lazy on purpose so the sketches stay out of the entry bundle the navbar rides on
const product = () => import('./productArt') as Promise<ArtModule>;
// eslint-disable-next-line no-restricted-syntax -- lazy on purpose so the sketches stay out of the entry bundle the navbar rides on
const workspace = () => import('./workspaceArt') as Promise<ArtModule>;
// eslint-disable-next-line no-restricted-syntax -- lazy on purpose so the sketches stay out of the entry bundle the navbar rides on
const resources = () => import('./resourcesArt') as Promise<ArtModule>;
// eslint-disable-next-line no-restricted-syntax -- lazy on purpose so the sketches stay out of the entry bundle the navbar rides on
const trust = () => import('./trustArt') as Promise<ArtModule>;

const GOLD = ['#D4AF37', 'rgba(212, 175, 55, 0.16)'] as const;
const BLUE = ['#8fb8ff', 'rgba(143, 184, 255, 0.16)'] as const;
const ROSE = ['#f29b8f', 'rgba(242, 155, 143, 0.16)'] as const;
const AMBER = ['#f5c07a', 'rgba(245, 192, 122, 0.16)'] as const;
const GREEN = ['#7fd49a', 'rgba(127, 212, 154, 0.16)'] as const;
const VIOLET = ['#b3a4ff', 'rgba(179, 164, 255, 0.16)'] as const;

const spec = (
  icon: LucideIcon,
  [accent, glow]: readonly [string, string],
  Art: ComponentType<ArtProps>,
): PreviewSpec => ({ icon, accent, glow, Art });

export const NAV_PREVIEWS: Record<string, PreviewSpec> = {
  'meet-phil': spec(Sparkles, GOLD, lazyArt(product, 'PhilArt')),
  grants: spec(FileText, BLUE, lazyArt(workspace, 'GrantsArt')),
  donors: spec(Heart, ROSE, lazyArt(workspace, 'DonorsArt')),
  programs: spec(Users, AMBER, lazyArt(workspace, 'ProgramsArt')),
  finances: spec(Wallet, GREEN, lazyArt(workspace, 'FinancesArt')),
  'giving-map': spec(MapIcon, VIOLET, lazyArt(product, 'MapArt')),
  // Resources
  guide: spec(BookOpen, GOLD, lazyArt(resources, 'GuideArt')),
  blog: spec(PenLine, ROSE, lazyArt(resources, 'BlogArt')),
  changelog: spec(History, BLUE, lazyArt(resources, 'ChangelogArt')),
  support: spec(CircleHelp, GREEN, lazyArt(resources, 'SupportArt')),
  about: spec(UsersRound, AMBER, lazyArt(resources, 'AboutArt')),
  'brand-kit': spec(Palette, VIOLET, lazyArt(resources, 'BrandKitArt')),
  // Trust
  'why-trust-us': spec(ShieldCheck, GOLD, lazyArt(trust, 'WhyTrustArt')),
  privacy: spec(Eye, BLUE, lazyArt(trust, 'PrivacyArt')),
  security: spec(Lock, GREEN, lazyArt(trust, 'SecurityArt')),
};
