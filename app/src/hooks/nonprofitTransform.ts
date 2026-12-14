import { isValidMapNonprofitRow } from '@lib/mapNonprofitFeed';

const normalizeUrl = (maybeUrl) => {
  if (!maybeUrl) return null;
  if (typeof maybeUrl !== 'string') return null;
  const url = maybeUrl.trim();
  if (!url) return null;
  // Allow absolute URLs and absolute paths
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('/')) return url;
  return url;
};

/**
 * Logo Quality Control
 * Filters out logos that are actually social media icons, hosting platform logos,
 * or other mistakenly scraped images that aren't the actual org logo.
 */
const BLOCKED_LOGO_PATTERNS = [
  // Social media platform icons
  'facebook.com',
  'fbcdn.net',
  'instagram.com',
  'cdninstagram.com',
  'twitter.com',
  'twimg.com',
  'x.com',
  'abs.twimg.com',
  'linkedin.com',
  'licdn.com',
  'youtube.com',
  'ytimg.com',
  'tiktok.com',

  'wix.com',
  'wixstatic.com',
  'weebly.com',
  'godaddy.com',
  'wordpress.com',
  'wp.com',
  'shopify.com',

  // Corporate logos that get mistakenly scraped
  'intuit.com',
  'intuit-',
  'turbotax',
  'quickbooks',
  'mailchimp',
  'google.com/images',
  'gstatic.com',
  'paypal.com',
  'stripe.com',
  'venmo.com',
  'cashapp',

  // Generic/placeholder images
  'placeholder',
  'default-logo',
  'no-image',
  'blank.png',
  'blank.jpg',
  'logo-placeholder',

  // Common misidentified icons
  '/favicon',
  '/icon-',
  '/social-icon',
  '/share-icon',
  '/apple-touch-icon',
  '/android-chrome',
  '/mstile-',
];

const isValidLogo = (logoUrl) => {
  if (!logoUrl) return false;
  const lowerUrl = logoUrl.toLowerCase();

  // Check against blocked patterns
  for (const pattern of BLOCKED_LOGO_PATTERNS) {
    if (lowerUrl.includes(pattern)) {
      return false;
    }
  }

  return true;
};

/**
 * The ONE logo QC path for map pin faces: normalize, then drop anything on the
 * blocklist above (social icons, hosting-platform art, placeholders). Both the
 * legacy nonprofits feed (`transformNonprofit`) and the public_map_items
 * projection adapter (`mapPublicMapRowToDiscovery`) route through this, so a
 * scraped Facebook icon is rejected identically on either feed.
 */
export const sanitizeMapLogoUrl = (rawLogoUrl: unknown): string | null => {
  const url = normalizeUrl(rawLogoUrl);
  return isValidLogo(url) ? url : null;
};

const toNumberOrNull = (value) => {
  if (value === null || value === undefined || value === '') return null;
  const n = typeof value === 'number' ? value : parseFloat(value);
  return Number.isFinite(n) ? n : null;
};

/**
 * Transform raw Supabase data to frontend format.
 *
 * Note: the repo currently has mixed usage of camelCase + snake_case fields.
 * To avoid breaking consumers, we provide camelCase as the primary shape while
 * also including a few snake_case aliases where components still expect them.
 */
import { formatEIN } from '@utils/formatters';

export const transformNonprofit = (item) => {
  const lat = toNumberOrNull(item.latitude);
  const lng = toNumberOrNull(item.longitude);
  const hasCoords = lat !== null && lng !== null;

  // Apply logo QC - filter out social media icons and hosting platform logos
  const logoUrl = sanitizeMapLogoUrl(item.logo_url);

  const websiteUrl = normalizeUrl(item.website_url);
  const donationUrl = normalizeUrl(item.donation_url);
  const videoUrl = normalizeUrl(item.video_url);

  // Social accounts from the new JSONB column
  const socialAccounts = item.social_accounts || {};

  // Legacy individual social URL fields — backfill from social_accounts if the old columns are empty
  const instagramUrl = normalizeUrl(item.instagram_url) || normalizeUrl(socialAccounts.instagram);
  const twitterUrl =
    normalizeUrl(item.twitter_url || item.x_url) || normalizeUrl(socialAccounts.twitter);
  const linkedinUrl = normalizeUrl(item.linkedin_url) || normalizeUrl(socialAccounts.linkedin);

  // Format EIN
  const ein = formatEIN(item.ein);

  // Prefer `address` if it exists; otherwise fall back to a non-POINT `location`
  const location =
    item.address ||
    (item.location && typeof item.location === 'string' && !item.location.includes('POINT')
      ? item.location
      : '') ||
    '';

  return {
    id: item.id,
    name: item.name,
    category: item.category,
    organization_type: item.organization_type ?? null,
    tax_classification: item.tax_classification ?? null,
    ntee_code: item.ntee_code ?? null,
    description: item.description,
    location,
    address: item.address,
    ein, // Formatted EIN

    coordinates: hasCoords ? [lat, lng] : null,
    latitude: lat,
    longitude: lng,

    owner_id: item.owner_id,
    is_claimed: !!item.owner_id,
    isVerified: item.is_verified || item.plan_type === 'verified_partner',
    is_verified: item.is_verified || item.plan_type === 'verified_partner',
    // Earned transparency state, passed through verbatim. The strict `isNonprofitVerified`
    // helper reads this; partner/plan status must never stand in for it.
    verification_status: item.verification_status ?? null,
    is_pending_claim: item.is_pending_claim,
    pending_owner_id: item.pending_owner_id,

    logoUrl,
    // The snake_case alias must carry the SAME sanitized value: consumers read
    // `logoUrl || logo_url` (see getNonprofitLogo), so a raw passthrough here
    // let every blocklisted URL bypass the QC above and paint a scraped social
    // icon on the pin anyway.
    logo_url: logoUrl,
    websiteUrl,
    website_url: item.website_url,
    donationUrl,
    donation_url: item.donation_url,
    videoUrl,
    video_url: item.video_url,
    instagramUrl,
    instagram_url: item.instagram_url,
    twitterUrl,
    twitter_url: item.twitter_url || item.x_url,
    linkedinUrl,
    linkedin_url: item.linkedin_url,
    social_accounts: socialAccounts,

    foundedYear: item.founded_year,
    founded_year: item.founded_year,
    review: item.review,
    issue: item.issue,
    solution: item.solution,

    contactEmail: item.contact_email,
    contact_email: item.contact_email,
    contactPhone: item.contact_phone,
    contact_phone: item.contact_phone,
    email: item.email,
    phone: item.phone,

    galleryImages: item.gallery_images || [],
    gallery_images: item.gallery_images || [],
    mission_images: item.mission_images || [],
    hero_image_url: item.hero_image_url,

    is_priority: !!item.is_priority,
    random_weight: item.random_weight ?? null,
    // Public test org uses DB `plan_type` / `subscription_status` (same as real orgs).
    // Set tier in Supabase (e.g. `free` for empty state, or `pro`/`verified` when testing).
    plan_type: item.plan_type || 'free',
    subscription_status: item.subscription_status || 'inactive',

    impact_item_name: item.impact_item_name,
    impact_item_cost: item.impact_item_cost,

    quality_tier: item.quality_tier,
    quality_score: item.quality_score,
    trust_score: item.trust_score,
    discovery_tags: item.discovery_tags || [],
    ai_impact_summary: item.ai_impact_summary,

    executiveDirector: {
      name: item.executive_director_name,
      imageUrl: item.executive_director_image_url,
      quote: item.executive_director_quote,
      email: item.executive_director_email,
    },

    revenue: item.revenue,
    annual_revenue: item.annual_revenue ?? item.revenue,
    estimated_budget_tier: item.estimated_budget_tier,
    operating_scale: item.operating_scale,
    service_geography: item.service_geography,
    expenses: item.expenses,
    assets: item.assets,
    liabilities: item.liabilities,
    county: item.county,
    country: item.country ?? null,
    subsection: item.subsection,

    stripe_account_id: item.stripe_account_id,
    charges_enabled: item.charges_enabled,

    // Dashboard → Map rollup fields (auto-updated by DB triggers)
    estimated_staff_tier: item.estimated_staff_tier || 'small',
    active_campaigns: item.active_campaigns || [],
    total_donations_received: toNumberOrNull(item.total_donations_received) ?? 0,
    donation_count: item.donation_count ?? 0,
  };
};

/** Validate that a nonprofit has valid, displayable map data. */
export const isValidNonprofit = (item) => isValidMapNonprofitRow(item);

export function processNonprofitRows(rows: unknown[]) {
  return rows
    .filter(isValidNonprofit)
    .map(transformNonprofit)
    .filter((np) => np.coordinates !== null);
}

/**
 * Tier-priority streaming phases. The globe paints `global` orgs first, then
 * `national` (visible at z3.5+), then `regional` (z5.5+), then `local` plus
 * rows with no operating_scale yet (z7.5+). This matches the v6 zoom-band
 * opacity curve in useDiscoveryGLMarkers and replaces the old offset-only
 * pagination that mixed every tier together.
 */
