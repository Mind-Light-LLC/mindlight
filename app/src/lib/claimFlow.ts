import type { FederatedNonprofit } from '@lib/nonprofitFederatedSearch';

export const CLAIM_SELECTED_NONPROFIT_KEY = 'onboarding_selected_nonprofit';
export const PENDING_CLAIM_KEY = 'pending_claim';
export const CLAIM_RESUME_STATE_KEY = 'claim_resume_state';
export const CLAIM_PROFILE_DRAFT_KEY = 'onboarding_profile';
export const WORKSPACE_SIGNUP_PATH = '/onboarding';

type ClaimPathOptions = {
  source?: string | null;
  status?: string | null;
};

/**
 * Build a URL that routes the user into the canonical workspace signup flow.
 *
 * That flow is the search-first onboarding chain at `/onboarding`. It used to be
 * `/create-account`, which since 2026-08-13 only bounces here: a claim CTA (the
 * map profile sheet, pricing, the dashboard service modal) was landing people on
 * the donor/funder account-type picker instead of the org they had just picked.
 * `status` is surfaced as `onboarding_status` to avoid clashing with other
 * `status` query params on the chain.
 */
export function buildClaimPath(options: ClaimPathOptions = {}) {
  const params = new URLSearchParams();

  if (options.source) params.set('source', options.source);
  if (options.status) params.set('onboarding_status', options.status);

  const query = params.toString();
  return query ? `${WORKSPACE_SIGNUP_PATH}?${query}` : WORKSPACE_SIGNUP_PATH;
}

type ClaimRedirectOptions = ClaimPathOptions & {
  nonprofit?: Record<string, any> | null;
  target?: '_self' | '_blank';
};

type ClaimOrgRecord = Record<string, unknown>;

const asText = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

const asFiniteNumber = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

/**
 * `location` is jsonb on public.nonprofits and has been seen holding both an
 * object and a plain address string, so a caller's flat `city` wins when it has
 * one and the jsonb is only read as the fallback.
 */
function readLocationField(
  record: ClaimOrgRecord,
  key: 'city' | 'state' | 'address' | 'zip',
): string {
  const direct = asText(record[key]);
  if (direct) return direct;

  const location = record.location;
  if (location && typeof location === 'object') {
    return asText((location as ClaimOrgRecord)[key]);
  }
  if (key === 'address' && typeof location === 'string') return location.trim();
  return '';
}

/**
 * The organization a visitor is looking at, in the shape the onboarding chain
 * takes as a `landingPick`.
 *
 * Why this exists: a claim CTA used to carry nothing. It staged the org in
 * localStorage under CLAIM_SELECTED_NONPROFIT_KEY, which nothing has ever read,
 * and then handed the chain an empty router state, so someone who pressed
 * "Claim this nonprofit" on their own organization arrived at a blank search box
 * and had to find it a second time.
 *
 * `source: 'mindlight'` is not a guess. Every caller holds a row read from
 * public.nonprofits, and that value is what routes provisioning down the
 * link-an-existing-row path rather than provisioning fresh from a registry EIN.
 * Do not reuse this mapper for a row from any other register.
 *
 * Returns null when the record cannot identify an organization; the chain then
 * opens on its search step, which is the old behavior.
 */
export function toClaimLandingPick(
  record: ClaimOrgRecord | null | undefined,
): FederatedNonprofit | null {
  if (!record) return null;

  const id = asText(record.id);
  const name = asText(record.name);
  if (!id || !name) return null;

  return {
    id,
    name,
    ein: asText(record.ein) || null,
    city: readLocationField(record, 'city'),
    state: readLocationField(record, 'state'),
    address:
      readLocationField(record, 'address') ||
      asText(record.address_line1) ||
      asText(record.mailing_address),
    zip: readLocationField(record, 'zip'),
    category: asText(record.category),
    description: asText(record.description) || asText(record.issue),
    logo_url: asText(record.logo_url) || null,
    website_url: asText(record.website_url) || asText(record.websiteUrl) || null,
    // Carried so the chain can tell "claim this" from "request access to this";
    // a row with an owner ends in a join request rather than a new workspace.
    owner_id: asText(record.owner_id) || null,
    source: 'mindlight',
    is_verified: record.is_verified === true,
    total_revenue: asFiniteNumber(record.total_revenue) ?? asFiniteNumber(record.annual_revenue),
    ntee_code: asText(record.ntee_code) || null,
  };
}

export function stageSelectedNonprofitForClaim(nonprofit: Record<string, any> | null | undefined) {
  if (!nonprofit || typeof window === 'undefined') return;

  const staged = {
    id: nonprofit.id || null,
    owner_id: nonprofit.owner_id || null,
    name: nonprofit.name || '',
    ein: nonprofit.ein || '',
    website_url: nonprofit.website_url || nonprofit.website || '',
    category: nonprofit.category || '',
    city:
      nonprofit.city ||
      (typeof nonprofit.location === 'object' ? nonprofit.location?.city : '') ||
      '',
    state:
      nonprofit.state ||
      (typeof nonprofit.location === 'object' ? nonprofit.location?.state : '') ||
      '',
    description: nonprofit.description || nonprofit.issue || '',
    address:
      nonprofit.address ||
      nonprofit.address_line1 ||
      nonprofit.mailing_address ||
      (typeof nonprofit.location === 'string' ? nonprofit.location : nonprofit.location?.address) ||
      '',
    logo_url: nonprofit.logo_url || '',
    contact_email: nonprofit.contact_email || '',
  };

  localStorage.setItem(CLAIM_SELECTED_NONPROFIT_KEY, JSON.stringify(staged));
}

export function redirectToClaimPage(options: ClaimRedirectOptions = {}) {
  if (typeof window === 'undefined') return;

  if (options.nonprofit) {
    stageSelectedNonprofitForClaim(options.nonprofit);
  }

  const claimPath = buildClaimPath(options);

  if (options.target === '_blank') {
    window.open(claimPath, '_blank', 'noopener,noreferrer');
    return;
  }

  window.location.assign(claimPath);
}

export function readPendingClaim() {
  if (typeof window === 'undefined') return null;

  try {
    const stored = localStorage.getItem(PENDING_CLAIM_KEY);
    return stored ? JSON.parse(stored) : null;
  } catch {
    return null;
  }
}

export function clearPendingClaim() {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(PENDING_CLAIM_KEY);
}

export function readClaimResumeState() {
  if (typeof window === 'undefined') return null;

  try {
    const stored = localStorage.getItem(CLAIM_RESUME_STATE_KEY);
    return stored ? JSON.parse(stored) : null;
  } catch {
    return null;
  }
}

export function writeClaimResumeState(state: Record<string, any>) {
  if (typeof window === 'undefined') return;

  localStorage.setItem(
    CLAIM_RESUME_STATE_KEY,
    JSON.stringify({
      ...state,
      timestamp: state.timestamp || new Date().toISOString(),
    }),
  );
}

export function clearClaimResumeState() {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(CLAIM_RESUME_STATE_KEY);
}

export function clearClaimBootstrapState() {
  if (typeof window === 'undefined') return;

  localStorage.removeItem(CLAIM_SELECTED_NONPROFIT_KEY);
  localStorage.removeItem(CLAIM_PROFILE_DRAFT_KEY);
}

export function hasDashboardReadyClaim(claim: Record<string, any> | null | undefined) {
  if (!claim) return false;

  const decision = claim.decision || '';
  const claimStatus = claim.claimStatus || claim.status || '';
  return claim.dashboardReady === true && decision === 'approved' && claimStatus === 'approved';
}

export function hasPendingClaimStatus(claim: Record<string, any> | null | undefined) {
  if (!claim) return false;

  const decision = claim.decision || '';
  const claimStatus = claim.claimStatus || claim.status || '';
  const dashboardReady = claim.dashboardReady === true;
  const emailVerificationRequired = claim.emailVerificationRequired === true;
  const dashboardAccessPending = claim.dashboardAccessPending === true;

  return (
    !dashboardReady &&
    (dashboardAccessPending ||
      emailVerificationRequired ||
      decision !== 'approved' ||
      claimStatus !== 'approved')
  );
}
