/**
 * Create-account registration-identifier path:
 * 1) Mind Light `nonprofits` by identifier (directory + email vs on-file website/contact).
 * 2) Else, FOR THE UNITED STATES ONLY, ProPublica by EIN + Scout preview for the
 *    website, then the same email-domain rules (registry path).
 *
 * THIS FILE WAS THE WALL. It rejected any identifier that was not exactly nine
 * digits, which is the shape of a US EIN and of nothing else. A Canadian charity's
 * Business Number is nine digits plus RR plus four; an Australian ABN is eleven.
 * So no organization outside the United States could provision a workspace at all,
 * and every later piece of international work was unreachable behind it.
 *
 * Validation now comes from the jurisdiction registry, which already knows each
 * country's real format. Two things did NOT change, on purpose:
 *   - The Mind Light directory lookup still runs for every country. Non-US
 *     registration numbers live in the same `ein` column by design, so looking for
 *     an existing workspace by identifier is correct everywhere and is what stops
 *     a second person claiming an org that already has an owner, an admin or an
 *     active team member (see isWorkspaceClaimed).
 *   - The ProPublica lookup stays US-only, because it IS the IRS dataset. For any
 *     other country there is no enrichment source wired yet, so the flow falls
 *     through to the name the user typed rather than pretending to enrich it.
 */
import { createClient } from 'npm:@supabase/supabase-js@2.39.3';
import { buildServiceAuthHeaders, getSupabaseAdminKey } from './supabaseSecretKey.ts';
import { buildClaimVerification, cleanEin } from '../nonprofit-api/claimDecision.ts';
import { resolveJurisdiction } from './jurisdiction/jurisdictionRegistry.ts';
import { matchesIdentityPattern } from './jurisdiction/jurisdictionTypes.ts';

/**
 * Whether we could PROVE the caller works at this organization.
 *
 * 'verified' is the old ok path: their email is on the org's website domain, or it
 * is the contact address on file. 'unverified' is what used to be a terminal
 * refusal (`no_public_website` / `email_domain_mismatch`). It is no longer
 * terminal, because refusing there refused essentially every real signup: only
 * 0.03% of the IRS Business Master File is in our directory, so almost every
 * caller takes the not-in-database path, and a nonprofit whose ED uses Gmail
 * could never finish. The workspace is provisioned either way; what 'unverified'
 * costs is OWNERSHIP, not access. See the caller in nonprofit-api for the split.
 */
export type AffiliationVerdict = 'verified' | 'unverified';

export type EinAffiliationDraft = {
  name: string;
  ein: string;
  /** Null when no public website could be confirmed. That is no longer terminal: it
   * downgrades the signup to an unverified workspace instead of refusing it. */
  website_url: string | null;
  city: string | null;
  state: string | null;
  description: string | null;
  logo_url: string | null;
  /**
   * The address the organization publishes, as Scout found it. Carried through and
   * PERSISTED, which it previously was not: the preview fetched it, used it for the
   * email-domain comparison, and then dropped it on the floor. That left
   * contact_email set on 13 of 630 live orgs, so route 3 of the verification menu
   * ("mail a code to the address the org publishes") had almost no data to work
   * with and would have shipped dead for exactly the people it exists to serve.
   */
  contact_email: string | null;
};

export type EinAffiliationOk =
  | {
      ok: true;
      existsInDb: true;
      nonprofitId: string;
      organizationName: string;
      websiteUrl: string | null;
      emailMatchStatus: string;
      affiliation: AffiliationVerdict;
    }
  | {
      ok: true;
      existsInDb: false;
      nonprofitId: null;
      draft: EinAffiliationDraft;
      emailMatchStatus: string;
      affiliation: AffiliationVerdict;
    };

export type EinAffiliationErr = {
  ok: false;
  code: string;
  message: string;
  /** Set on `already_claimed` so the caller can route to the request-access door. */
  nonprofitId?: string;
  nonprofitName?: string | null;
};

/**
 * What the database says about who already works in an organization.
 *
 * Membership is written through two doors: `nonprofit_admins` (ownership) and
 * `nonprofit_team` (access). The in-database writers, `claim_nonprofit` and
 * `accept_team_invitation`, insert `nonprofit_team` only and never touch
 * `owner_id`, so a real staffed org can carry zero admin rows and a null owner
 * (ONB-2: one prod org had exactly that, with an active team admin and a
 * 35-person roster). Only rows with status 'active' count, on both tables, and a
 * team row counts only when it belongs to a real profile (roster rows imported
 * without a sign-in have profile_id null).
 */
export type WorkspaceClaimEvidence = {
  ownerId: string | null;
  activeAdminRows: number;
  activeTeamMembersWithProfile: number;
};

export function isWorkspaceClaimed(evidence: WorkspaceClaimEvidence): boolean {
  const hasOwner = typeof evidence.ownerId === 'string' && evidence.ownerId.trim() !== '';
  return hasOwner || evidence.activeAdminRows > 0 || evidence.activeTeamMembersWithProfile > 0;
}

export type EinAffiliationResult = EinAffiliationOk | EinAffiliationErr;

function formatEin(einDigits: string) {
  if (einDigits.length !== 9) return einDigits;
  return `${einDigits.slice(0, 2)}-${einDigits.slice(2)}`;
}

async function invokeScoutPreview(
  org: Record<string, unknown>,
): Promise<Record<string, unknown> | null> {
  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceRoleKey = getSupabaseAdminKey();
  if (!supabaseUrl || !serviceRoleKey) return null;

  const resp = await fetch(`${supabaseUrl}/functions/v1/scout`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...buildServiceAuthHeaders(serviceRoleKey),
    },
    body: JSON.stringify({ task: 'preview', organization: org }),
  });

  const data = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
  if (!resp.ok) return null;
  return data;
}

async function fetchProPublicaOrg(
  einDigits: string,
): Promise<{ name: string; city: string; state: string } | null> {
  const url = `https://projects.propublica.org/nonprofits/api/v2/search.json?q=${encodeURIComponent(einDigits)}`;
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    clearTimeout(timeout);
    if (!res.ok) return null;
    const json = (await res.json()) as {
      organizations?: Array<{ ein: number; name: string; city: string; state: string }>;
    };
    const orgs = json.organizations || [];
    const match = orgs.find((o) => String(o.ein) === einDigits) || orgs[0];
    if (!match?.name) return null;
    const title = (s: string) =>
      s
        .split(/\s+/)
        .filter(Boolean)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join(' ');
    return {
      name: title(match.name || ''),
      city: title(match.city || ''),
      state: (match.state || '').toUpperCase(),
    };
  } catch {
    return null;
  }
}

async function findNonprofitByEin(
  // deno-lint-ignore no-explicit-any
  supabase: any,
  einDigits: string,
): Promise<Record<string, unknown> | null> {
  const formattedEin = formatEin(einDigits);

  const { data: byExact, error: err1 } = await supabase
    .from('nonprofits')
    .select(
      'id, name, ein, website_url, data_sources, contact_email, owner_id, city, state, description, logo_url',
    )
    .or(`ein.eq.${einDigits},ein.eq.${formattedEin}`)
    .limit(24);

  if (err1) {
    console.warn('[createAccountEinAffiliation] EIN query (exact) failed:', err1.message);
  }

  const rows = (byExact || []) as Array<Record<string, unknown>>;
  const match = rows.find((r) => cleanEin(String(r.ein ?? '')) === einDigits);

  if (match?.id) {
    return match;
  }

  const { data: loose, error: err2 } = await supabase
    .from('nonprofits')
    .select(
      'id, name, ein, website_url, data_sources, contact_email, owner_id, city, state, description, logo_url',
    )
    .ilike('ein', `%${einDigits}%`)
    .limit(40);

  if (err2) {
    console.warn('[createAccountEinAffiliation] EIN query (ilike) failed:', err2.message);
    return null;
  }

  const looseRows = (loose || []) as Array<Record<string, unknown>>;
  const looseMatch = looseRows.find((r) => cleanEin(String(r.ein ?? '')) === einDigits);
  return looseMatch || null;
}

/** Strip human formatting so "12-3456789" and "123456789 RR 0001" both normalize. */
function normalizeIdentifier(raw: string): string {
  return (raw ?? '').replace(/[\s-]/g, '').toUpperCase();
}

export async function resolveCreateAccountEinAffiliation(input: {
  workEmail: string;
  einRaw: string;
  organizationName: string;
  /** ISO 3166-1 alpha-2. Absent means the United States, the pre-spine default. */
  country?: string;
}): Promise<EinAffiliationResult> {
  const profile = resolveJurisdiction(input.country ?? 'US');
  const isUnitedStates = profile.code === 'US';

  // The identifier as the country writes it. For the US this is still the nine
  // digits every downstream US lookup expects; elsewhere it keeps the letters
  // (a Business Number's RR segment) that make it valid.
  const identifier = normalizeIdentifier(input.einRaw);
  if (!matchesIdentityPattern(profile, identifier)) {
    return {
      ok: false,
      code: 'invalid_registration_id',
      message: `Enter a valid ${profile.identity.label}. ${profile.identity.helpText}`,
    };
  }

  // `cleanEin` keeps digits only, which is right for the US path and its
  // ProPublica / BMF lookups. Everywhere else the full identifier is the key.
  const einDigits = isUnitedStates ? cleanEin(input.einRaw) : identifier;

  const workEmail = input.workEmail.trim().toLowerCase();
  if (!workEmail.includes('@')) {
    return { ok: false, code: 'invalid_email', message: 'A valid work email is required.' };
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceRoleKey = getSupabaseAdminKey();
  if (!supabaseUrl || !serviceRoleKey) {
    return {
      ok: false,
      code: 'config',
      message: 'Workspace verification is temporarily unavailable.',
    };
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey);
  const formattedEin = formatEin(einDigits);

  const np = await findNonprofitByEin(supabase, einDigits);

  if (np?.id) {
    const nonprofitId = np.id as string;
    // Both doors, both filtered on status. Reading nonprofit_admins alone let a
    // stranger with the public EIN be provisioned ACTIVE into a staffed org.
    const [adminLookup, teamLookup] = await Promise.all([
      supabase
        .from('nonprofit_admins')
        .select('id')
        .eq('nonprofit_id', nonprofitId)
        .eq('status', 'active')
        .limit(1),
      supabase
        .from('nonprofit_team')
        .select('id')
        .eq('nonprofit_id', nonprofitId)
        .eq('status', 'active')
        .not('profile_id', 'is', null)
        .limit(1),
    ]);

    // Fail closed: if we cannot read membership we cannot say the org is free.
    const lookupError = adminLookup.error ?? teamLookup.error;
    if (lookupError) {
      console.warn('[createAccountEinAffiliation] membership lookup failed:', lookupError.message);
      return {
        ok: false,
        code: 'claim_check_unavailable',
        message: 'We could not confirm who already works in this organization. Try again shortly.',
      };
    }

    const claimed = isWorkspaceClaimed({
      ownerId: typeof np.owner_id === 'string' ? np.owner_id : null,
      activeAdminRows: adminLookup.data?.length ?? 0,
      activeTeamMembersWithProfile: teamLookup.data?.length ?? 0,
    });

    if (claimed) {
      return {
        ok: false,
        code: 'already_claimed',
        message:
          'This organization already has people working in it on Mind Light. Ask one of them to invite you, or request access.',
        nonprofitId,
        nonprofitName: typeof np.name === 'string' ? np.name : null,
      };
    }

    const v = buildClaimVerification(
      {
        claimantEmail: workEmail,
        ein: formattedEin,
        organizationName: input.organizationName.trim() || (np.name as string),
      },
      np,
    );

    // NOT a refusal any more. An unmatched email means we cannot prove affiliation,
    // so the caller provisions an UNVERIFIED workspace: full internal product, no
    // ownership of the organization and no nonprofit_admins row. This branch is
    // reached only when isWorkspaceClaimed is false: no owner, no active admin and
    // no active team member, so nobody is being joined without an invitation.
    return {
      ok: true,
      existsInDb: true,
      nonprofitId: np.id as string,
      organizationName: np.name as string,
      websiteUrl: (np.website_url as string) || null,
      emailMatchStatus: v.emailMatchStatus,
      affiliation: v.affiliationCleared ? 'verified' : 'unverified',
    };
  }

  // ProPublica IS the IRS dataset, so it can only answer for the United States.
  // Calling it with a Business Number would be a guaranteed miss dressed up as a
  // lookup; skipping it makes the flow fall through to the name the user typed,
  // which is the honest behavior until a per-country register adapter lands (B1).
  const pp = isUnitedStates ? await fetchProPublicaOrg(einDigits) : null;
  const resolvedName = (input.organizationName.trim() || pp?.name || '').trim();
  if (!resolvedName) {
    return {
      ok: false,
      code: 'name_required',
      message: 'Enter your organization’s legal name. We could not resolve it from this EIN alone.',
    };
  }

  const preview = await invokeScoutPreview({
    name: resolvedName,
    ein: formattedEin,
    city: pp?.city || null,
    state: pp?.state || null,
  });

  const website =
    typeof preview?.website_url === 'string' && preview.website_url.trim()
      ? preview.website_url.trim()
      : '';

  const contactEmail =
    typeof preview?.contact_email === 'string' && preview.contact_email.trim()
      ? preview.contact_email.trim().toLowerCase()
      : '';

  const synthetic: Record<string, unknown> = {
    id: null,
    name: typeof preview?.organization_name === 'string' ? preview.organization_name : resolvedName,
    ein: formattedEin,
    website_url: website || null,
    contact_email: contactEmail || null,
    city: pp?.city || null,
    state: pp?.state || null,
    description: null,
    logo_url: typeof preview?.logo_url === 'string' ? preview.logo_url : null,
    owner_id: null,
  };

  // An org with no findable website used to die here. Many real nonprofits have
  // none, and the check is ours to fail rather than theirs: it asks whether SCOUT
  // could find a site, not whether the caller is legitimate.
  const v = buildClaimVerification(
    {
      claimantEmail: workEmail,
      ein: formattedEin,
      organizationName: resolvedName,
    },
    synthetic,
  );

  const draftName = (synthetic.name as string) || resolvedName;

  return {
    ok: true,
    existsInDb: false,
    nonprofitId: null,
    draft: {
      name: draftName,
      ein: formattedEin,
      website_url: website || null,
      contact_email: contactEmail || null,
      city: (synthetic.city as string) || null,
      state: (synthetic.state as string) || null,
      description: null,
      logo_url: (synthetic.logo_url as string) || null,
    },
    emailMatchStatus: v.emailMatchStatus,
    // No website means affiliationCleared cannot be true, so this correctly reads
    // 'unverified' for the no-public-website case without a separate branch.
    affiliation: v.affiliationCleared ? 'verified' : 'unverified',
  };
}
