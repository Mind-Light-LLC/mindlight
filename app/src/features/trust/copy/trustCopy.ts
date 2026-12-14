/**
 * Single source for user-facing trust / registry copy (progressive disclosure).
 * Tone: institutional, precise — not hype.
 */

export const TRUST_TOOLTIP_REGISTRY =
  'Summarizes public IRS lists we refresh on a schedule. Not a rating of impact, ethics, or donor suitability.';

export const TRUST_DISCLAIMER_LEGAL =
  'Mind Light summarizes public data for convenience. Confirm tax status with the IRS or a qualified professional before donating.';

export const TRUST_SECURITY_BLURB =
  'Attestation signing keys stay in hardened infrastructure and are never sent to your browser. Access is limited to automated verification jobs and authorized operators.';

export const IRS_LINKS = {
  bmf: 'https://www.irs.gov/charities-non-profits/exempt-organizations-business-master-file-extract-eo-bmf',
  pub78: 'https://www.irs.gov/charities-non-profits/tax-exempt-organization-search',
  autoRev: 'https://www.irs.gov/charities-non-profits/automatic-revocation-list',
} as const;

export function tierHeadline(tier: number): string {
  switch (tier) {
    case 0:
      return 'Listing profile';
    case 1:
      return 'Active registry record';
    case 2:
      return 'Transparent signals';
    case 3:
      return 'Operated on Mind Light';
    case 4:
      return 'Endorsements on file';
    default:
      return 'Registry status';
  }
}

export function tierSubtitle(tier: number): string {
  switch (tier) {
    case 0:
      return 'No IRS-backed Mind Light snapshot is associated with this profile yet, or the EIN does not match our latest public-data run.';
    case 1:
      return 'Matches public exempt-organization records; eligibility details may still be incomplete in our snapshot.';
    case 2:
      return 'Additional public-record signals (for example Form 990 filing or state registration) strengthen the picture; still not a quality judgment.';
    case 3:
      return 'Workspace identity and payment readiness signals are active in Mind Light, in addition to public registry data.';
    case 4:
      return 'Third-party endorsement attestations are on file, alongside registry and workspace signals.';
    default:
      return '';
  }
}

/** Short label for compact UI (map hover, pills). */
export function tierGlanceLabel(tier: number): string {
  switch (tier) {
    case 0:
      return 'Registry: pending';
    case 1:
      return 'Registry: active';
    case 2:
      return 'Registry: transparent';
    case 3:
      return 'Operated';
    case 4:
      return 'Endorsed';
    default:
      return 'Registry';
  }
}

export const CLAIM_TYPE_LABELS: Record<string, string> = {
  'irs.exists': 'Listed in IRS exempt org data',
  'irs.tax_deductible': 'Deductibility signal (Pub 78 / BMF)',
  'irs.in_good_standing': 'Good standing / revocation signal',
  'irs.form_990_filed': 'Form 990 filing signal',
  'state.registered': 'State charity registration',
  'identity.officer_verified': 'Workspace officer verified',
  'identity.payment_active': 'Donations / payouts active',
  'endorsement.candid_seal': 'Candid endorsement',
  'endorsement.charity_navigator': 'Charity Navigator endorsement',
};

/**
 * Signature-status copy for the attestation ledger.
 *
 * The browser check (verifyAttestationInBrowser) proves exactly two things:
 * Mind Light issued the claim, and the claim value is unaltered since signing.
 * Signing intentionally covers the canonicalized claim value alone, never the
 * envelope, the source data, or any outcome. These labels name the signature,
 * never the truth of the claim; do not reintroduce a bare "Verified".
 */
export const SIGNATURE_STATUS_VALID = 'Signature valid';
export const SIGNATURE_STATUS_FAILED = 'Signature check failed';
export const SIGNATURE_STATUS_ERROR = 'Check error';
export const SIGNATURE_STATUS_NO_KEY = 'No active public key';

export const SIGNATURE_METHOD_NOTE =
  'How this check works: your browser verifies an Ed25519 signature over each canonicalized claim value, using the Mind Light public key published on this page. The signature covers the claim value only, not the surrounding metadata.';

export const SIGNATURE_MEANING_NOTE =
  "A valid signature proves that Mind Light issued this claim and that its value is unaltered since signing. It does not establish that the underlying source data was correct, and it says nothing about an organization's outcomes or quality.";

export const SIGNATURE_PUBLISH_BULLET =
  'Ed25519 signatures over each claim value (proof of issuer and integrity, not of accuracy)';

export const SIGNATURE_DONT_CLAIM_BULLET = 'That a valid signature makes a claim true';

export const ATTESTATION_LEDGER_INTRO =
  "Each row is a claim issued by Mind Light's verification pipeline. Your browser checks the Ed25519 signature on each claim value against our published public key. A valid signature confirms who issued the claim and that its value is unaltered; it does not confirm the claim itself was true.";

export function sourceLabel(source: string): string {
  if (source === 'irs.bmf') return 'IRS Business Master File extract';
  if (source === 'irs.pub78') return 'IRS Publication 78 data';
  if (source === 'irs.auto_rev') return 'IRS auto-revocation list';
  return source;
}
