/**
 * Jurisdiction literacy for Phil's grounding (Edge / Deno runtime).
 *
 * This is the module a user actually feels. Everything else in this directory is
 * plumbing; this is where a Canadian charity stops being told about its "EIN"
 * and its "Form 990" by an agent that had no idea which country it was in.
 *
 * WHAT IT REPLACES. Phil's live system prompt (`philWorkflowPrompt.ts`) framed
 * every organization on earth with one line: `EIN: {value}.` There was no
 * country in the prompt at all, so the model had nothing to reason from and
 * confidently produced US tax advice for anyone. That is not a cosmetic bug: a
 * charity acting on Form 990 guidance when it files a T3010 has been actively
 * misled by the product.
 *
 * THE BRIEFING IS PROHIBITIVE, NOT DECORATIVE. Each block ends in an
 * instruction about what Phil must NOT claim, because the failure mode is never
 * that Phil omits the jurisdiction, it is that Phil fills the gap with the US
 * default. Saying "this org is Canadian" does not stop a model from reaching for
 * 990 vocabulary; "do not reference Form 990 schedules for this organization"
 * does.
 *
 * TOKEN DISCIPLINE. This lands in a prompt with an 8000-token context budget
 * shared across a dozen sections, so the briefing stays compact and drops any
 * line whose profile field is absent rather than emitting an empty header.
 *
 * Pure string building. No I/O. No `any`.
 */

import { effectiveTier, type JurisdictionProfile } from './jurisdictionTypes.ts';
import { effectiveRail } from './jurisdictionRegistry.ts';

/** How much of the platform works, phrased for a model rather than a schema. */
const TIER_PHRASING: Readonly<Record<string, string>> = Object.freeze({
  full_operations:
    'full operations: identity verified against a public register, giving rail live, grant sources wired',
  verified_giving:
    'verified with giving: identity verified against a public register, giving available, grant sources not yet wired',
  verified_workspace:
    'verified workspace: identity verified against a public register, money rails deliberately held',
  attested_workspace:
    'attested workspace: identity established by document review rather than a register lookup, money rails held',
});

/** The identity line. The single highest-value correction in the whole file. */
function identityLine(profile: JurisdictionProfile, identifier: string | null): string {
  const named = `Its statutory identifier is the ${profile.identity.label}, issued by ${profile.identity.authority}`;
  const value = identifier ? `. On file: ${identifier}` : '. None on file yet';
  const guard =
    profile.code === 'US'
      ? '.'
      : `. Never call it an EIN and never format it as one; "${profile.identity.shortLabel}" is the term this organization uses.`;
  return `${named}${value}${guard}`;
}

/** The filing line. Prevents 990 vocabulary leaking into a non-US workspace. */
function filingLine(profile: JurisdictionProfile): string | null {
  if (!profile.filing) {
    return `We have not established this jurisdiction's annual return. Do not name a filing instrument or a deadline for this organization.`;
  }
  const base = `Annual filing: ${profile.filing.name} (${profile.filing.authority}).`;
  const note = profile.filing.note ? ` ${profile.filing.note}` : '';
  const guard =
    profile.code === 'US'
      ? ''
      : ' Do not reference Form 990, its schedules, its parts, or its filing thresholds for this organization.';
  return `${base}${note}${guard}`;
}

/** The money line. Stops a bare dollar sign reading as USD. */
function moneyLine(profile: JurisdictionProfile): string {
  const guard =
    profile.money.currency === 'USD'
      ? ''
      : ` Never render a figure with a bare dollar sign, which would read as USD; always mark it as ${profile.money.currency}.`;
  return `Currency: ${profile.money.currency}, formatted for the ${profile.money.locale} locale.${guard}`;
}

/** The comms line. The one that keeps a CASL org from getting a US-shaped answer. */
function commsLine(profile: JurisdictionProfile): string {
  const base = `Outbound email and SMS on this organization's behalf are governed by ${profile.comms.law}. ${profile.comms.note}`;
  const guard =
    profile.comms.model === 'opt_in'
      ? ` This is an opt-in regime: before proposing any bulk send, say plainly that consent must already be on file for each recipient, and never describe a send as ready while the consent state is unknown.`
      : ` This is an opt-out regime: a send may proceed without prior consent, but every message needs a working unsubscribe and the organization's physical postal address.`;
  return `${base}${guard}`;
}

/** The rail line. Stops Phil offering a receipt it has no authority to issue. */
function railLine(profile: JurisdictionProfile): string {
  const rail = effectiveRail(profile);
  if (rail === 'partner_delegated') {
    return `Giving rail: delegated to a partner. ${profile.receipting.note} Do not offer to generate, draft, or format a tax receipt for this organization; if asked, say the partner issues it.`;
  }
  if (rail === 'held') {
    return `Giving rail: not enabled for this jurisdiction. The organization can record gifts it collected elsewhere, but cannot currently accept a gift through this platform. Say that plainly rather than implying a donation page is available.`;
  }
  const instrument = profile.receipting.instrument ?? 'acknowledgment';
  return `Giving rail: live. The organization issues its own ${instrument}. ${profile.receipting.note}`;
}

/** The coverage line. Keeps Phil from implying grant matches that cannot exist. */
function grantsLine(profile: JurisdictionProfile): string | null {
  if (profile.grants.wired) return null;
  const portals =
    profile.grants.portals.length > 0
      ? ` Known sources for this country that are not yet connected: ${profile.grants.portals.join(', ')}.`
      : '';
  return `Grant discovery has no sources wired for this country, so there are no grant matches to report for this organization. Do not imply otherwise.${portals}`;
}

export interface JurisdictionBriefingInput {
  readonly profile: JurisdictionProfile;
  /** The organization's registration identifier as stored, or null. */
  readonly identifier?: string | null;
  /** Organization name, used only to make the opening sentence read naturally. */
  readonly organizationName?: string | null;
}

/**
 * The JURISDICTION block for Phil's system prompt.
 *
 * Returns a section with its own header so callers can splice it in beside the
 * other prompt sections without reformatting. Never returns an empty string: a
 * US organization still gets the block, because the US posture is a decision the
 * model should be able to see rather than an absence it has to assume.
 */
export function buildJurisdictionBriefing(input: JurisdictionBriefingInput): string {
  const { profile, identifier = null, organizationName = null } = input;
  const who = organizationName ? `${organizationName} is` : 'This organization is';
  const tier = TIER_PHRASING[effectiveTier(profile)] ?? 'attested workspace';

  const lines = [
    `${who} registered in ${profile.name}.`,
    identityLine(profile, identifier),
    filingLine(profile),
    moneyLine(profile),
    commsLine(profile),
    railLine(profile),
    grantsLine(profile),
    `Platform coverage for this jurisdiction: ${tier}.`,
  ].filter((line): line is string => typeof line === 'string' && line.length > 0);

  return ['JURISDICTION:', ...lines.map((line) => `- ${line}`)].join('\n');
}

/**
 * The identity label pair for any surface that used to hardcode "EIN".
 * Returns null when there is nothing on file, so a caller can omit the line
 * rather than print an empty label.
 */
export function formatIdentityForDisplay(
  profile: JurisdictionProfile,
  identifier: string | null | undefined,
): { label: string; value: string } | null {
  const trimmed = (identifier ?? '').trim();
  if (trimmed.length === 0) return null;
  return { label: profile.identity.shortLabel, value: trimmed };
}

/**
 * Honest refusal sentences keyed by the thing a user might ask for. Mirrors the
 * surface registry's `reason` contract: when the platform cannot do something in
 * this jurisdiction, there is one agreed sentence for it rather than whatever
 * the model improvises.
 */
export function jurisdictionRefusals(
  profile: JurisdictionProfile,
): Readonly<Record<string, string | null>> {
  const rail = effectiveRail(profile);
  return Object.freeze({
    generate_tax_receipt:
      rail === 'partner_delegated'
        ? `${profile.name} receipting runs through the giving partner, which is the receipting charity. It issues the official receipt, so Mind Light does not generate one.`
        : profile.receipting.issuer === 'none'
          ? `We have not modelled a donation receipt for ${profile.name}, so I cannot produce one that would satisfy your tax authority.`
          : null,
    accept_donation:
      rail === 'held'
        ? `The giving rail is not enabled for ${profile.name} yet, so this workspace cannot take a gift directly. You can still record gifts collected elsewhere.`
        : null,
    find_grants: !profile.grants.wired
      ? `No ${profile.name} grant sources are connected yet, so I have nothing to search. I would be inventing matches if I answered.`
      : null,
    file_990:
      profile.code === 'US'
        ? null
        : `${profile.name} does not use Form 990. Your annual return is the ${profile.filing?.name ?? 'return set by your national authority'}.`,
  });
}
