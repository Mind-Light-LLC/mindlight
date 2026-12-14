/**
 * What a nonprofit in this country must actually do to be fully operational
 * (Edge / Deno runtime).
 *
 * The registry already knows a country's identity document, its annual return,
 * its public register, who issues its receipts and which statute governs its
 * outbound mail. What it never did was say those out loud as OBLIGATIONS: the
 * ordered set of things an organization has to satisfy before it is a going
 * concern in its own jurisdiction. Every consumer that wanted that list built
 * its own, which is how a US-shaped checklist ends up in front of a French
 * association.
 *
 * THIS MODULE INVENTS NOTHING. Every sentence is derived from a field already on
 * the profile, and where the profile has nothing the obligation is emitted as
 * `unestablished` and says so in plain words. That is the whole design: an
 * honest gap is a legitimate output, and a fabricated rule is not. We are not a
 * law firm and this list is not legal advice; it names the instrument and the
 * authority so a reader can go and check, which is the only claim we can back.
 *
 * WHY THE ORDER IS FIXED. It is the order an organization actually meets these:
 * you register, you become findable on a public register, you file annually, you
 * receipt the gifts you take, you obey the rules about contacting people, and
 * your money is denominated in something. A consumer that wants a subset filters
 * by id rather than reordering, so two surfaces can never disagree about
 * sequence.
 *
 * Pure derivation. No I/O. No `any`.
 */

import { effectiveTier, type JurisdictionProfile } from './jurisdictionTypes.ts';
import { effectiveRail } from './jurisdictionRegistry.ts';

/**
 * How firm the obligation is.
 *
 * `unestablished` is load-bearing rather than a nullish placeholder: it is the
 * difference between "this country has no such requirement" and "we have not
 * researched this country", and collapsing the two is exactly how a platform
 * tells a charity it has nothing to file.
 */
export type ObligationStatus =
  /** The organization must do this to operate. */
  | 'required'
  /** Applies only in a named circumstance, stated in the requirement sentence. */
  | 'conditional'
  /** We have not established this country's rule. We say so rather than guess. */
  | 'unestablished';

export type ObligationId =
  | 'registration'
  | 'public_register'
  | 'annual_filing'
  | 'receipting'
  | 'fundraising_comms'
  | 'money';

/** One thing an organization in this jurisdiction has to satisfy. */
export interface JurisdictionObligation {
  readonly id: ObligationId;
  /** Two or three words. The row label. */
  readonly title: string;
  /** One sentence a non-lawyer can act on. Never more than one. */
  readonly requirement: string;
  /** The body that imposes or receives it. Null where none is established. */
  readonly authority: string | null;
  /** Where a reader can verify it themselves. Null where we have no public url. */
  readonly sourceUrl: string | null;
  readonly status: ObligationStatus;
}

/**
 * "a" or "an" for a label the registry supplies.
 *
 * Written on the letter rather than the sound, which is the approximation this
 * can afford: every identity label in the registry is a plain noun phrase
 * ("Employer Identification Number", "CRA Business Number", "Charity
 * Registration Number", "Numéro RNA"), and the letter rule is right for all of
 * them. It is wrong for the classic exceptions ("a European...", "an hour"), so
 * a profile author adding a label starting with EU-, U-something-consonant, or a
 * silent H should read this sentence back before shipping it.
 */
function article(label: string): 'a' | 'an' {
  return /^[aeiou]/i.test(label.trim()) ? 'an' : 'a';
}

/** Registration: the statutory identity every other obligation hangs off. */
function registrationObligation(profile: JurisdictionProfile): JurisdictionObligation {
  return {
    id: 'registration',
    title: 'Registration',
    requirement: `Holds ${article(profile.identity.label)} ${profile.identity.label}, issued by ${profile.identity.authority}.`,
    authority: profile.identity.authority,
    sourceUrl: null,
    status: 'required',
  };
}

/**
 * The public register.
 *
 * `wired` is about US, not about them: it says whether an adapter in this
 * codebase can query the register today. A register that exists and that we
 * cannot yet query is still a real obligation, so the status stays `required`
 * and only the sentence changes. Conflating "we have not built the lookup" with
 * "the country has no register" would understate a real duty.
 */
function publicRegisterObligation(profile: JurisdictionProfile): JurisdictionObligation {
  if (profile.registry.kind === 'none') {
    return {
      id: 'public_register',
      title: 'Public register',
      requirement:
        'We have not established a public register of nonprofits for this country, so there is no listing to verify against.',
      authority: null,
      sourceUrl: null,
      status: 'unestablished',
    };
  }
  const checkable = profile.registry.wired
    ? 'Mind Light checks this register directly.'
    : 'Mind Light does not query this register yet, so identity here rests on document review.';
  return {
    id: 'public_register',
    title: 'Public register',
    requirement: `Listed on the ${profile.registry.name}. ${checkable}`,
    authority: profile.registry.name,
    sourceUrl: profile.registry.url,
    status: 'required',
  };
}

/** The annual return. Null filing means unresearched, never "nothing to file". */
function annualFilingObligation(profile: JurisdictionProfile): JurisdictionObligation {
  if (!profile.filing) {
    return {
      id: 'annual_filing',
      title: 'Annual filing',
      requirement:
        "We have not established this country's annual return, so we name no filing instrument and no deadline.",
      authority: null,
      sourceUrl: null,
      status: 'unestablished',
    };
  }
  const note = profile.filing.note ? ` ${profile.filing.note}` : '';
  return {
    id: 'annual_filing',
    title: 'Annual filing',
    requirement: `Files the ${profile.filing.name} with ${profile.filing.authority} each year.${note}`,
    authority: profile.filing.authority,
    sourceUrl: null,
    status: 'required',
  };
}

/**
 * Receipting.
 *
 * Reads the EFFECTIVE rail, not the declared one, so this never tells an
 * organization it issues its own receipt through a rail that is not deployed.
 */
function receiptingObligation(profile: JurisdictionProfile): JurisdictionObligation {
  const rail = effectiveRail(profile);
  if (profile.receipting.issuer === 'none') {
    return {
      id: 'receipting',
      title: 'Donation receipts',
      requirement: `We have not modelled a donation receipt for ${profile.name}. ${profile.receipting.note}`,
      authority: null,
      sourceUrl: null,
      status: 'unestablished',
    };
  }
  if (rail === 'partner_delegated' || profile.receipting.issuer === 'partner_rail') {
    return {
      id: 'receipting',
      title: 'Donation receipts',
      requirement: `A local partner receives the gift and issues the statutory receipt. ${profile.receipting.note}`,
      authority: null,
      sourceUrl: null,
      status: 'required',
    };
  }
  const instrument = profile.receipting.instrument ?? 'written acknowledgment';
  return {
    id: 'receipting',
    title: 'Donation receipts',
    requirement: `Issues its own ${instrument} to donors. ${profile.receipting.note}`,
    authority: null,
    sourceUrl: null,
    status: 'required',
  };
}

/**
 * Outbound fundraising communication.
 *
 * The opt-in / opt-out distinction is the single highest-consequence line here,
 * so it leads the sentence rather than trailing it. An `unresearched` regime
 * still emits a row: the profile fails closed to opt-in, and a reader is better
 * served knowing we have not researched their statute than seeing nothing.
 */
function commsObligation(profile: JurisdictionProfile): JurisdictionObligation {
  if (profile.comms.regime === 'unresearched') {
    return {
      id: 'fundraising_comms',
      title: 'Fundraising contact',
      requirement: `We have not modelled the electronic marketing rules for ${profile.name}, so Mind Light requires consent on file before any send. ${profile.comms.note}`,
      authority: null,
      sourceUrl: null,
      status: 'unestablished',
    };
  }
  const model =
    profile.comms.model === 'opt_in'
      ? 'Consent must be on file before a fundraising message is sent'
      : 'A fundraising message may be sent without prior consent';
  const address = profile.comms.requiresPhysicalAddress
    ? ', and every message carries the organization’s physical postal address'
    : '';
  return {
    id: 'fundraising_comms',
    title: 'Fundraising contact',
    requirement: `${model} under ${profile.comms.law}. Withdrawals are honored within ${profile.comms.unsubscribeHonorDays} days${address}.`,
    authority: profile.comms.law,
    sourceUrl: null,
    status: 'required',
  };
}

/** Currency, plus the honest state of the giving rail for this country. */
function moneyObligation(profile: JurisdictionProfile): JurisdictionObligation {
  const rail = effectiveRail(profile);
  const railNote =
    rail === 'held'
      ? ' Mind Light does not carry gifts for this country yet, so giving happens through the organization’s own channels.'
      : ' Gifts reach the organization through its own connected account.';
  return {
    id: 'money',
    title: 'Currency',
    requirement: `Reports and receipts in ${profile.money.currency}.${railNote}`,
    authority: null,
    sourceUrl: null,
    status: rail === 'held' ? 'conditional' : 'required',
  };
}

/**
 * The full obligation set for a jurisdiction, in the order an organization meets
 * them. Always returns six rows: a country we know nothing about produces six
 * honest `unestablished` rows rather than an empty list, because an empty list
 * reads as "nothing is required here" and that is never what we mean.
 */
export function jurisdictionObligations(
  profile: JurisdictionProfile,
): readonly JurisdictionObligation[] {
  return Object.freeze([
    registrationObligation(profile),
    publicRegisterObligation(profile),
    annualFilingObligation(profile),
    receiptingObligation(profile),
    commsObligation(profile),
    moneyObligation(profile),
  ]);
}

/**
 * One sentence summarizing how much of this list we can actually stand behind.
 *
 * Sits above the obligations wherever they render. It exists because a list of
 * six confident rows implies we verified all six, and for most countries in the
 * registry we have verified none of them against a live register.
 */
export function jurisdictionCoverageLine(profile: JurisdictionProfile): string {
  const tier = effectiveTier(profile);
  if (tier === 'full_operations') {
    return `Identity is checked against the ${profile.registry.name}, and grant sources for ${profile.name} are connected.`;
  }
  if (tier === 'verified_giving' || tier === 'verified_workspace') {
    return `Identity is checked against the ${profile.registry.name}. Grant sources for ${profile.name} are not connected yet.`;
  }
  /*
   * Country-agnostic when there is no register to name. The synthesized fallback
   * profile is called "Unrecognized jurisdiction (ZZ)", so interpolating it into
   * "does not query a {name} register" produced "a Unrecognized jurisdiction
   * (ZZ) register", which is both ungrammatical and reads as a place.
   */
  if (profile.registry.kind === 'none') {
    return 'Mind Light does not query a public register for this country yet, so identity here rests on document review rather than a lookup.';
  }
  return `Mind Light does not query the ${profile.registry.name} yet, so identity here rests on document review rather than a lookup.`;
}
