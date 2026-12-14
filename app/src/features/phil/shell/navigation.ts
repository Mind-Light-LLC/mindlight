import type { LucideIcon } from 'lucide-react';
import { colors } from '@styles/tokens';
import {
  BarChart3,
  Calendar,
  DollarSign,
  FileText,
  Film,
  Globe,
  Heart,
  Layers,
  LayoutDashboard,
  Megaphone,
  MessageCircle,
  MessageSquare,
  Route,
  ShieldAlert,
  ShieldCheck,
  Users,
} from 'lucide-react';

type DashboardTier = 'pro' | 'verified';

export interface DashboardNavDefinition {
  id: string;
  label: string;
  icon: LucideIcon;
  description?: string;
  /**
   * One-line tooltip copy for UtilityTooltip (quiet-surface rule: guidance in
   * tooltips, not banners). One sentence, under ~90 chars, descriptive only.
   */
  utility?: string;
  requiredTier?: DashboardTier;
  freeLimited?: boolean;
  demoOnly?: boolean;
  hideInDemo?: boolean;
  hidden?: boolean;
  adminOnly?: boolean;
  /**
   * Visible only to org leadership (founder, owner, executive director, admin
   * team roles) and platform admins. Access scoping, never tier scoping: it
   * must not be combined with requiredTier on the same item.
   */
  orgAdminOnly?: boolean;
  requiresVideoClient?: boolean;
  requiredCapability?: string;
  /**
   * Where the pill sits in the scene rail. `primary` pills render first, in
   * `railOrder`; every other pill lives in the rail's More group, which stays
   * one click away. Absent means More, so a new pill never crowds the top of
   * the rail by default.
   */
  railGroup?: 'primary';
  /** Order inside the primary group (lowest first). Only read with `railGroup`. */
  railOrder?: number;
}

export interface FeaturedServiceDefinition extends DashboardNavDefinition {
  accentColor: string;
}

export interface WorkspaceNavDefinition extends DashboardNavDefinition {}

export const FEATURED_SERVICES: FeaturedServiceDefinition[] = [
  {
    id: 'phil',
    label: 'Phil AI',
    icon: MessageSquare,
    description: 'Shared nonprofit operating thread',
    utility: 'Chat with Phil to draft, plan, and run work across your workspace.',
    accentColor: '#D4AF37',
    freeLimited: true,
  },
  {
    id: 'grants',
    label: 'Grant Management',
    icon: FileText,
    description:
      'Pipeline workspace: capture opportunities, track deadlines, draft with Phil, reuse boilerplate.',
    utility: 'Track grant opportunities, deadlines, and drafts in one pipeline.',
    accentColor: '#9B59B6',
  },
  {
    id: 'events',
    label: 'Event Management',
    icon: Calendar,
    description: 'Run outreach, logistics, and ticketing',
    utility: 'Plan events and manage outreach, logistics, and ticketing.',
    accentColor: '#F4703A',
    freeLimited: true,
    /** Restored 2026-07-28 (founder direction). Paid ticketing still gates to Pro inside EventsView. */
  },
  {
    id: 'client-portal',
    label: 'Video Projects',
    icon: Film,
    description: 'Production work, approvals, and delivery',
    utility: 'Review video production work, approvals, and deliveries.',
    accentColor: '#111827',
    requiresVideoClient: true,
    hideInDemo: true,
  },
];

/**
 * Accent hex for dashboard tabs / Phil quick starts (matches featured service colors where the same workflow exists).
 */
export const DASHBOARD_TAB_ACCENTS: Record<string, string> = {
  /** Home: converged workspace landing; brand gold to read as the signature record view. */
  home: '#D4AF37',
  phil: '#D4AF37',
  grants: '#9B59B6',
  events: '#F4703A',
  /** Workspace “Campaigns” uses the megaphone accent in product chrome. */
  campaigns: '#2563EB',
  /** Programs: distinct emerald (workspace-only tab). */
  programs: '#059669',
  /** Discovery Map — globe blue (workspace). */
  'discovery-map': '#0ea5e9',
  /** Financial Management — emerald (workspace + glass shell). */
  financials: colors.financialManagementAccent,
  /** Trail — cross-pillar timeline; brand gold to read as the signature record view. */
  trail: '#D4AF37',
  /** Donor Intelligence — rose (workspace). */
  donors: '#db2777',
  team: '#6366f1',
  /**
   * Team Chat: its own workspace since 2026-11-16 (founder direction). Cyan is a
   * placeholder for his pick; it measures 103 from the Giving Map blue at its
   * closest, against the 60 the palette asks between workspaces.
   */
  'team-chat': '#0891b2',
  volunteers: '#7c3aed',
  settings: '#64748b',
  /**
   * Verification: workspace trust surface, teal. Moved to teal-700 on
   * 2026-08-10 so it clears the 60 separation from the Programs green; the old
   * `#0d9488` measured 54.7. Canonical value is `workspaceAccent.verification`.
   */
  verification: '#0f766e',
};

/** Brand gold fallback for tabs without a mapped accent. */
export const DASHBOARD_TAB_ACCENT_FALLBACK = '#D4AF37';

/** Resolve a tab id to its workspace accent hex, falling back to brand gold. */
export const accentForTab = (tabId: string): string =>
  DASHBOARD_TAB_ACCENTS[tabId] ?? DASHBOARD_TAB_ACCENT_FALLBACK;

/**
 * Phil's per-window empty-state copy lives in `philWindowPurpose.ts` (it
 * replaced the capability-card wall on 2026-08-11 and is split out so this
 * routing module stays under the modularity cap).
 */

/** Shared one-line utility copy keyed by workspace id (same id, same copy in every nav list). */
const WORKSPACE_UTILITY_COPY: Record<string, string> = {
  phil: 'Ask Phil to draft, plan, and run work across your workspace.',
  home: 'Your workspace home: updates, next steps, and the Trail in one place.',
  overview: 'Your workspace home: key signals and quick paths into each area.',
  trail: 'Cross-team timeline of everything recorded in your workspace.',
  grants: 'Track grant opportunities, deadlines, and drafts in one pipeline.',
  'discovery-map': 'See your organization and nearby community partners on the globe.',
  programs: 'Define programs and track the people and outcomes behind each.',
  financials: 'Cash, income, funds, spending, and board-ready reports.',
  campaigns: 'Plan fundraising campaigns and track progress toward goals.',
  events: 'Plan events, manage RSVPs, and sell tickets in one place.',
  impact: 'Outcome reporting that builds on your verified records.',
  team: 'Invite teammates and manage roles and permissions.',
  'team-chat': 'Channels and direct messages with the people in your workspace.',
  donors: 'Donor relationships, gifts, and stewardship in one view.',
  verification:
    'Whether you are meeting your obligations, the evidence behind each answer, and what verification unlocks.',
  'platform-admin': 'Internal platform administration tools.',
};

export const WORKSPACE_NAV_ITEMS: WorkspaceNavDefinition[] = [
  { id: 'team', label: 'Team', icon: Users, utility: WORKSPACE_UTILITY_COPY.team },
  // Team Chat has a pill in WORKSPACE_NAV_PILLS and no row here, the way Home
  // has none (Dishant, 2026-11-17). This list is what Phil's capability map and
  // workspace atlas are held to, and Team Chat has no Phil mode of its own yet.
  // 'volunteers' folded into the Team workspace (founder direction 2026-08-12):
  // TeamView owns a Volunteers group, and the id aliases to `team` in
  // normalizeDashboardTab and WORKSPACE_ALIASES, so stored allowlists and deep
  // links keep resolving. Supersedes the 2026-07-13 config-hide.
  {
    id: 'financials',
    label: 'Finances',
    icon: DollarSign,
    utility: WORKSPACE_UTILITY_COPY.financials,
    // Money console: reachable on every tier; analytics tabs gate per tab inside.
    freeLimited: true,
  },
  {
    id: 'donors',
    label: 'Donors',
    icon: Heart,
    utility: WORKSPACE_UTILITY_COPY.donors,
  },
  {
    id: 'campaigns',
    label: 'Campaigns',
    icon: Megaphone,
    utility: WORKSPACE_UTILITY_COPY.campaigns,
    /**
     * Visible again, matching the Campaigns pill in `WORKSPACE_NAV_PILLS`
     * (founder answer 2026-10-27: Campaigns comes back under More). The two
     * lists must say the same thing about it: `workspaceAtlasParity` reads
     * `NAV_ITEMS` (built from THIS list) while the rail the user sees is
     * `WORKSPACE_NAV_PILLS`, and `navigation.workspace.test.ts` fails when
     * they disagree. Config-hidden from 2026-08-18 until the reshape.
     */
  },
  {
    id: 'programs',
    label: 'Programs',
    icon: Layers,
    utility: WORKSPACE_UTILITY_COPY.programs,
    freeLimited: true,
  },
  {
    id: 'trail',
    label: 'Trail',
    icon: Route,
    utility: WORKSPACE_UTILITY_COPY.trail,
    /** Merged into Home (the spine renders there); id aliases to `home` via normalizeDashboardTab. */
    hidden: true,
  },
  {
    id: 'discovery-map',
    label: 'Giving Map',
    icon: Globe,
    utility: WORKSPACE_UTILITY_COPY['discovery-map'],
    /** Reconnected 2026-07-23: the Giving Map tab (route id stays `discovery-map`). */
  },
  {
    id: 'verification',
    label: 'Compliance',
    icon: ShieldCheck,
    utility: WORKSPACE_UTILITY_COPY.verification,
    orgAdminOnly: true,
    /**
     * Visible again (founder direction 2026-08-24: verification must be
     * "visually in the workspace"; the claim story ends with the org verifying
     * itself, and the tab was the only self-verification surface). This
     * reverses the 2026-08-05 config-hide, which had left `?tab=verification`
     * resolving with no visible door after the last Settings link was removed
     * on 2026-08-13. Still admin-only: verification acts for the whole org.
     */
  },
  {
    id: 'impact',
    label: 'Impact',
    icon: BarChart3,
    utility: WORKSPACE_UTILITY_COPY.impact,
    hideInDemo: true,
    hidden: true,
  },
  {
    id: 'platform-admin',
    label: 'Admin HQ',
    icon: ShieldAlert,
    utility: WORKSPACE_UTILITY_COPY['platform-admin'],
    adminOnly: true,
    hideInDemo: true,
  },
];

export const NAV_ITEMS = [...FEATURED_SERVICES, ...WORKSPACE_NAV_ITEMS];

/**
 * The scene rail: the workspace pills a signed-in person sees.
 *
 * Home is the signed-in landing tab again (workspace reshape, 2026-10-27). The
 * primary group reads Home, Finances, Donors, Programs, Grants
 * (`railGroup: 'primary'`, ordered by `railOrder`); every other visible pill
 * lives in the rail's More group, which `SceneRail` renders one click away and
 * opens on its own when the active tab lives there: Giving Map, Events, Team,
 * Team Chat, Compliance, Campaigns. Campaigns is visible again in this shape; it
 * was config-hidden from the Home convergence until the reshape.
 *
 * `phil` is no longer a rail pill. The tab id stays registered and navigable
 * (signed-in home and Phil's navigate catalog address it); it is hidden here so
 * the rail, the Guide and the corpus capture read the rail the way the person does.
 *
 * The array order below is the catalog order the Guide, the walkthrough and
 * the corpus capture read.
 */
export const WORKSPACE_NAV_PILLS: readonly WorkspaceNavDefinition[] = [
  {
    /** Converged landing: Overview + Trail merged into one Home surface; the signed-in home. */
    id: 'home',
    label: 'Home',
    icon: LayoutDashboard,
    utility: WORKSPACE_UTILITY_COPY.home,
    railGroup: 'primary',
    railOrder: 0,
  },
  {
    /** Phil's full page. Off the primary rail pills; signed-in default and dark Phil door open it. */
    id: 'phil',
    label: 'Phil',
    icon: MessageSquare,
    utility: WORKSPACE_UTILITY_COPY.phil,
    hidden: true,
  },
  {
    id: 'grants',
    label: 'Grants',
    icon: FileText,
    utility: WORKSPACE_UTILITY_COPY.grants,
    railGroup: 'primary',
    railOrder: 4,
  },
  {
    /** Beachhead wedge alongside Grants: donor relationships in the rail. */
    id: 'donors',
    label: 'Donors',
    icon: Heart,
    utility: WORKSPACE_UTILITY_COPY.donors,
    railGroup: 'primary',
    railOrder: 2,
  },
  {
    id: 'discovery-map',
    label: 'Giving Map',
    icon: Globe,
    utility: WORKSPACE_UTILITY_COPY['discovery-map'],
    /** Reconnected 2026-07-23: the Giving Map tab (route id stays `discovery-map`). */
  },
  {
    id: 'programs',
    label: 'Programs',
    icon: Layers,
    utility: WORKSPACE_UTILITY_COPY.programs,
    freeLimited: true,
    railGroup: 'primary',
    railOrder: 3,
  },
  {
    id: 'financials',
    label: 'Finances',
    icon: DollarSign,
    utility: WORKSPACE_UTILITY_COPY.financials,
    // Finances console: reachable on every tier; analytics tabs gate per tab inside.
    freeLimited: true,
    railGroup: 'primary',
    railOrder: 1,
  },
  {
    // Free to create and manage; paid ticketing gates to Pro inside EventsView.
    id: 'events',
    label: 'Events',
    icon: Calendar,
    utility: WORKSPACE_UTILITY_COPY.events,
    freeLimited: true,
    /** Restored 2026-07-28 (founder direction); events also carry pins on the Giving Map. */
  },
  {
    id: 'campaigns',
    label: 'Campaigns',
    icon: Megaphone,
    utility: WORKSPACE_UTILITY_COPY.campaigns,
    /** Back under More (founder answer 2026-10-27); config-hidden from 2026-08-18 until then. */
  },
  {
    id: 'impact',
    label: 'Impact',
    icon: BarChart3,
    utility: WORKSPACE_UTILITY_COPY.impact,
    hideInDemo: true,
    hidden: true,
  },
  { id: 'team', label: 'Team', icon: Users, utility: WORKSPACE_UTILITY_COPY.team },
  {
    /** Its own workspace under More (founder direction 2026-11-16), opened at `?tab=team-chat`. */
    id: 'team-chat',
    label: 'Team Chat',
    icon: MessageCircle,
    utility: WORKSPACE_UTILITY_COPY['team-chat'],
  },
  // 'volunteers' folded into the Team workspace (founder direction 2026-08-12);
  // see the matching note in WORKSPACE_NAV_ITEMS above.
  {
    id: 'verification',
    label: 'Compliance',
    icon: ShieldCheck,
    utility: WORKSPACE_UTILITY_COPY.verification,
    orgAdminOnly: true,
    /**
     * Visible again (founder direction 2026-08-24: verification must be
     * "visually in the workspace"; the claim story ends with the org verifying
     * itself, and the tab was the only self-verification surface). This
     * reverses the 2026-08-05 config-hide, which had left `?tab=verification`
     * resolving with no visible door after the last Settings link was removed
     * on 2026-08-13. Still admin-only: verification acts for the whole org.
     */
  },
];
