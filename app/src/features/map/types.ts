/**
 * `nonprofit_location` covers an org's chapters, branches, and program sites.
 * The projection has emitted it since migration 20260605054320; it styles and
 * filters as an organization pin (same category color as the HQ it belongs to),
 * which is why the layer filters treat anything that is not an event or a
 * campaign as the organization layer.
 */
export type DiscoveryMapItemType = 'nonprofit_hq' | 'event' | 'campaign' | 'nonprofit_location';

export type DiscoveryNonprofit = {
  id: string;
  name?: string | null;
  /** Host profile for `/nonprofit/:id` when `id` is a public map projection row. */
  profileRouteNonprofitId?: string;
  /** Populated when markers come from `public_map_items`; drives layer filters and marker styling. */
  mapItemType?: DiscoveryMapItemType;
  /** Underlying source entity ID (e.g. event_id or campaign_id) from public_map_items. */
  sourceId?: string;
  category?: string | null;
  description?: string | null;
  location?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  /** ISO-ish country code from `nonprofits.country` (e.g. US, CA, GB). */
  country?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  coordinates?: [number, number] | null;
  logoUrl?: string | null;
  logo_url?: string | null;
  videoUrl?: string | null;
  video_url?: string | null;
  is_priority?: boolean | null;
  is_verified?: boolean | null;
  isVerified?: boolean | null;
  /**
   * Earned transparency-verification state from `nonprofits.verification_status`.
   * Only the literal 'verified' is a real, earned signal. Partner or plan status must
   * never populate this (score-integrity non-negotiable).
   */
  verification_status?: string | null;
  quality_tier?: string | null;
  plan_type?: string | null;
  organization_type?: string | null;
  ntee_code?: string | null;
  tax_classification?: string | null;
  /** IRS subsection code (e.g. 501(c)(3)). */
  subsection?: string | null;
  live_campaigns?: Array<{ id?: string | null; name?: string | null }>;
  /**
   * Giving signal from the public_map_items projection metadata (server-computed
   * by the same four-part gate as the donation Edge paths). Absent until the
   * giving-signal migration is applied; treat undefined as "no signal".
   */
  accepts_donations?: boolean;
  giving_methods?: string[];
  /**
   * Phase 1 — donor-side transparency fields. These come from the existing `nonprofits` table
   * (populated by a past Candid/GuideStar batch import). They may be `null` on map projections
   * that haven't been backfilled yet. The result card uses them to decide whether to render
   * the "Transparent" badge — when fields are missing, the badge gracefully disappears.
   */
  ein?: string | null;
  program_expense_percent?: number | null;
  admin_expense_percent?: number | null;
  fundraising_expense_percent?: number | null;
  annual_revenue?: number | null;
  annual_expenses?: number | null;
  /** Form 990 / enrichment revenue (alias used by progressive nonprofit fetch). */
  revenue?: number | null;
  /** Enrichment tier when exact revenue is unavailable (`micro` … `major`). */
  estimated_budget_tier?: string | null;
  estimated_staff_tier?: string | null;
  guidestar_url?: string | null;
  nccs_url?: string | null;
  last_enriched_at?: string | null;
  /** IRS-backed tier when `nonprofit_trust_signals` row exists (ingest + recompute). Omitted = no snapshot row yet. */
  trust_tier?: number;
  trust_computed_at?: string;
  /** Normalized 9-digit EIN for `/verify/:ein` (from trust row or nonprofit.ein). */
  trust_ein_norm?: string | null;
  /** Activity pulse — most recent workspace activity (from public_map_items.last_activity_at). */
  lastActivityAt?: string | null;
  /** Enrichment: `local` | `regional` | `national` | `global` — drives map tier visibility. */
  operating_scale?: string | null;
  /**
   * Set ONLY by the workspace own-organization feed (`buildOrgMapPoints`), where
   * the whole feed is one org's own places and upcoming events. Those pins skip
   * the operating-scale tier gate so an org whose sites span several regions can
   * still see all of them while zooming its own map.
   *
   * This is not an all-pins-at-all-zooms bypass: marker budgets, collision, and
   * viewport selection all still apply, and the donor feeds never set this flag,
   * so `/map` and the homepage globe keep the tiered reveal exactly as specified
   * in docs/engineering/DISCOVERY_MAP_AGENT_RULES.md.
   */
  ownWorkspacePin?: boolean;
  /** Workspace setting: how the org describes its service footprint on the map. */
  service_geography?: string | null;
  discovery_tags?: string[] | null;
  ai_impact_summary?: string | null;
  review?: string | null;
  issue?: string | null;
  solution?: string | null;
};

/** Donor-facing annual budget band (IRS enrichment tiers). */
export type DiscoveryOrgSizeFilter = 'all' | 'micro' | 'small' | 'medium' | 'large' | 'major';

export type DiscoveryMapFilters = {
  query: string;
  category: string;
  type: string;
  /** Annual budget band from Form 990 / enrichment data. */
  orgSize: DiscoveryOrgSizeFilter;
  partnerOnly: boolean;
  videoOnly: boolean;
  verifiedOnly: boolean;
  showNonprofitHq: boolean;
  showEvents: boolean;
  showCampaigns: boolean;
};

export type DiscoveryMapMode = 'homepage' | 'standalone' | 'workspace';

/** Phase 7 — top-level discovery mode the user picks at the bottom of the map. */
/**
 * Watch was removed 2026-07-30 on founder direction. It cost a third of the most valuable
 * control on the screen to open a film overlay over a largely empty partner list. The
 * video-story filter survives as a sidebar preference (`filters.videoOnly`), so nothing that
 * worked is lost.
 */
export type DiscoveryMapMode2 = 'discover' | 'events';

/**
 * Phase 8 — geographic density tier. Drives how many markers we render at a given zoom level
 * so the global view doesn't drown in 2,500+ pins. Phase 9 wires this to the Local/State/
 * National/Global dial in the sidebar.
 */
export type DiscoveryDensityTier = 'global' | 'national' | 'regional' | 'local';
