/**
 * GENERATED FILE. Do not edit by hand.
 *
 * Source: supabase/functions/_shared/jurisdiction/
 * Regenerate: npm run jurisdiction:manifest
 *
 * Carries only what a browser needs to name, mask and validate an identifier,
 * to format money, and to PRINT what governs an organization. Consent rules,
 * the giving rail and registry adapter details stay server-side on purpose:
 * every decision that uses them is one the client must not be trusted to make,
 * which is why obligations arrive as finished sentences rather than as the
 * fields they were derived from.
 */

export const JURISDICTION_MANIFEST_VERSION = '1.0.0' as const;

/** How firm an obligation is. `unestablished` means unresearched, not absent. */
export type ClientObligationStatus = 'required' | 'conditional' | 'unestablished';

export type ClientObligationId =
  | 'registration'
  | 'public_register'
  | 'annual_filing'
  | 'receipting'
  | 'fundraising_comms'
  | 'money';

/**
 * One thing an organization in this jurisdiction must satisfy to be fully
 * operational. Derived server-side by `jurisdictionObligations`; the browser
 * renders these and never recomputes them.
 */
export interface ClientJurisdictionObligation {
  readonly id: ClientObligationId;
  readonly title: string;
  readonly requirement: string;
  readonly authority: string | null;
  readonly sourceUrl: string | null;
  readonly status: ClientObligationStatus;
}

export interface ClientJurisdictionProfile {
  readonly code: string;
  readonly name: string;
  readonly tier:
    'full_operations' | 'verified_giving' | 'verified_workspace' | 'attested_workspace';
  readonly language: string;
  readonly currency: string;
  readonly locale: string;
  readonly identityLabel: string;
  readonly identityShortLabel: string;
  readonly identityMask: string | null;
  /** Regex SOURCE, matched against the identifier with spaces and hyphens removed. */
  readonly identityPattern: string;
  readonly identityHelpText: string;
  readonly identityAuthority: string;
  readonly filingName: string | null;
  readonly filingAuthority: string | null;
  readonly registryWired: boolean;
  readonly grantsWired: boolean;
  readonly railHeld: boolean;
  /** One sentence on how much of the list below we can actually stand behind. */
  readonly coverageLine: string;
  /** Always six rows, in the order an organization meets them. */
  readonly obligations: readonly ClientJurisdictionObligation[];
}

export const CLIENT_JURISDICTIONS: readonly ClientJurisdictionProfile[] = Object.freeze([
  {
    code: 'US',
    name: 'United States',
    tier: 'full_operations',
    language: 'en-US',
    currency: 'USD',
    locale: 'en-US',
    identityLabel: 'Employer Identification Number (EIN)',
    identityShortLabel: 'EIN',
    identityMask: 'XX-XXXXXXX',
    identityPattern: '^\\d{9}$',
    identityHelpText: 'Nine digits, shown on your IRS determination letter as XX-XXXXXXX.',
    identityAuthority: 'Internal Revenue Service',
    filingName: 'Form 990',
    filingAuthority: 'Internal Revenue Service',
    registryWired: true,
    grantsWired: true,
    railHeld: false,
    coverageLine:
      'Identity is checked against the IRS Business Master File via ProPublica Nonprofit Explorer, and grant sources for United States are connected.',
    obligations: [
      {
        id: 'registration',
        title: 'Registration',
        requirement:
          'Holds an Employer Identification Number (EIN), issued by Internal Revenue Service.',
        authority: 'Internal Revenue Service',
        sourceUrl: null,
        status: 'required',
      },
      {
        id: 'public_register',
        title: 'Public register',
        requirement:
          'Listed on the IRS Business Master File via ProPublica Nonprofit Explorer. Mind Light checks this register directly.',
        authority: 'IRS Business Master File via ProPublica Nonprofit Explorer',
        sourceUrl: 'https://projects.propublica.org/nonprofits/api/v2',
        status: 'required',
      },
      {
        id: 'annual_filing',
        title: 'Annual filing',
        requirement:
          'Files the Form 990 with Internal Revenue Service each year. Variant depends on gross receipts: 990-N, 990-EZ, or full 990.',
        authority: 'Internal Revenue Service',
        sourceUrl: null,
        status: 'required',
      },
      {
        id: 'receipting',
        title: 'Donation receipts',
        requirement:
          'Issues its own written acknowledgment to donors. The organization issues its own acknowledgment. A contemporaneous written acknowledgment is required for any single contribution of 250 dollars or more.',
        authority: null,
        sourceUrl: null,
        status: 'required',
      },
      {
        id: 'fundraising_comms',
        title: 'Fundraising contact',
        requirement:
          'A fundraising message may be sent without prior consent under CAN-SPAM. Withdrawals are honored within 10 days, and every message carries the organization’s physical postal address.',
        authority: 'CAN-SPAM',
        sourceUrl: null,
        status: 'required',
      },
      {
        id: 'money',
        title: 'Currency',
        requirement:
          'Reports and receipts in USD. Gifts reach the organization through its own connected account.',
        authority: null,
        sourceUrl: null,
        status: 'required',
      },
    ],
  },
  {
    code: 'CA',
    name: 'Canada',
    tier: 'attested_workspace',
    language: 'en-CA',
    currency: 'CAD',
    locale: 'en-CA',
    identityLabel: 'CRA Business Number (BN/RR)',
    identityShortLabel: 'BN',
    identityMask: 'XXXXXXXXX RR XXXX',
    identityPattern: '^\\d{9}RR\\d{4}$',
    identityHelpText:
      'Fifteen characters: your nine-digit Business Number, then the RR program identifier, then the four-digit reference number.',
    identityAuthority: 'Canada Revenue Agency',
    filingName: 'T3010 Registered Charity Information Return',
    filingAuthority: 'Canada Revenue Agency',
    registryWired: false,
    grantsWired: false,
    railHeld: true,
    coverageLine:
      'Mind Light does not query the CRA Charities Listing yet, so identity here rests on document review rather than a lookup.',
    obligations: [
      {
        id: 'registration',
        title: 'Registration',
        requirement: 'Holds a CRA Business Number (BN/RR), issued by Canada Revenue Agency.',
        authority: 'Canada Revenue Agency',
        sourceUrl: null,
        status: 'required',
      },
      {
        id: 'public_register',
        title: 'Public register',
        requirement:
          'Listed on the CRA Charities Listing. Mind Light does not query this register yet, so identity here rests on document review.',
        authority: 'CRA Charities Listing',
        sourceUrl: 'https://apps.cra-arc.gc.ca/ebci/hacc/srch/pub',
        status: 'required',
      },
      {
        id: 'annual_filing',
        title: 'Annual filing',
        requirement:
          'Files the T3010 Registered Charity Information Return with Canada Revenue Agency each year. Due within six months of the fiscal period end. This is not a Form 990 and shares none of its schedules.',
        authority: 'Canada Revenue Agency',
        sourceUrl: null,
        status: 'required',
      },
      {
        id: 'receipting',
        title: 'Donation receipts',
        requirement:
          "A local partner receives the gift and issues the statutory receipt. Where giving runs through a partner rail, the partner is the receipting charity and issues the official donation receipt. Mind Light must not generate one: a CRA receipt requires the issuing charity's own Business Number, prescribed wording, and split receipting of any advantage.",
        authority: null,
        sourceUrl: null,
        status: 'required',
      },
      {
        id: 'fundraising_comms',
        title: 'Fundraising contact',
        requirement:
          'Consent must be on file before a fundraising message is sent under CASL. Withdrawals are honored within 10 days, and every message carries the organization’s physical postal address.',
        authority: 'CASL',
        sourceUrl: null,
        status: 'required',
      },
      {
        id: 'money',
        title: 'Currency',
        requirement:
          'Reports and receipts in CAD. Mind Light does not carry gifts for this country yet, so giving happens through the organization’s own channels.',
        authority: null,
        sourceUrl: null,
        status: 'conditional',
      },
    ],
  },
  {
    code: 'GB',
    name: 'United Kingdom',
    tier: 'attested_workspace',
    language: 'en-GB',
    currency: 'GBP',
    locale: 'en-GB',
    identityLabel: 'Charity Registration Number',
    identityShortLabel: 'Charity No.',
    identityMask: 'XXXXXXX',
    identityPattern: '^\\d{6,8}$',
    identityHelpText:
      'Six to eight digits from the Charity Commission register. Scottish and Northern Irish charities use OSCR and CCNI numbers instead.',
    identityAuthority: 'Charity Commission for England and Wales',
    filingName: 'Annual Return',
    filingAuthority: 'Charity Commission',
    registryWired: false,
    grantsWired: false,
    railHeld: true,
    coverageLine:
      'Mind Light does not query the Charity Commission register API, with CharityBase as fallback yet, so identity here rests on document review rather than a lookup.',
    obligations: [
      {
        id: 'registration',
        title: 'Registration',
        requirement:
          'Holds a Charity Registration Number, issued by Charity Commission for England and Wales.',
        authority: 'Charity Commission for England and Wales',
        sourceUrl: null,
        status: 'required',
      },
      {
        id: 'public_register',
        title: 'Public register',
        requirement:
          'Listed on the Charity Commission register API, with CharityBase as fallback. Mind Light does not query this register yet, so identity here rests on document review.',
        authority: 'Charity Commission register API, with CharityBase as fallback',
        sourceUrl: 'https://api.charitycommission.gov.uk/register/api',
        status: 'required',
      },
      {
        id: 'annual_filing',
        title: 'Annual filing',
        requirement:
          'Files the Annual Return with Charity Commission each year. Filed within 10 months of the financial year end. Thresholds determine whether accounts need independent examination or audit.',
        authority: 'Charity Commission',
        sourceUrl: null,
        status: 'required',
      },
      {
        id: 'receipting',
        title: 'Donation receipts',
        requirement:
          'Issues its own written acknowledgment to donors. The UK has no donor tax receipt. The charity collects a Gift Aid declaration and reclaims basic-rate tax from HMRC directly, which makes Gift Aid a giving mechanic to build, not a receipt template to translate.',
        authority: null,
        sourceUrl: null,
        status: 'required',
      },
      {
        id: 'fundraising_comms',
        title: 'Fundraising contact',
        requirement:
          'Consent must be on file before a fundraising message is sent under UK GDPR and PECR. Withdrawals are honored within 10 days, and every message carries the organization’s physical postal address.',
        authority: 'UK GDPR and PECR',
        sourceUrl: null,
        status: 'required',
      },
      {
        id: 'money',
        title: 'Currency',
        requirement:
          'Reports and receipts in GBP. Mind Light does not carry gifts for this country yet, so giving happens through the organization’s own channels.',
        authority: null,
        sourceUrl: null,
        status: 'conditional',
      },
    ],
  },
  {
    code: 'FR',
    name: 'France',
    tier: 'attested_workspace',
    language: 'fr-FR',
    currency: 'EUR',
    locale: 'fr-FR',
    identityLabel: 'Numéro RNA (Répertoire National des Associations)',
    identityShortLabel: 'RNA',
    identityMask: 'WXXXXXXXXX',
    identityPattern: '^W\\d{9}$',
    identityHelpText:
      'The letter W followed by nine digits, issued when the association is declared.',
    identityAuthority: 'Répertoire National des Associations',
    filingName: 'Comptes annuels',
    filingAuthority: 'Journal Officiel and the préfecture',
    registryWired: false,
    grantsWired: false,
    railHeld: true,
    coverageLine:
      'Mind Light does not query the RNA open API (entreprise.data.gouv.fr) yet, so identity here rests on document review rather than a lookup.',
    obligations: [
      {
        id: 'registration',
        title: 'Registration',
        requirement:
          'Holds a Numéro RNA (Répertoire National des Associations), issued by Répertoire National des Associations.',
        authority: 'Répertoire National des Associations',
        sourceUrl: null,
        status: 'required',
      },
      {
        id: 'public_register',
        title: 'Public register',
        requirement:
          'Listed on the RNA open API (entreprise.data.gouv.fr). Mind Light does not query this register yet, so identity here rests on document review.',
        authority: 'RNA open API (entreprise.data.gouv.fr)',
        sourceUrl: 'https://entreprise.data.gouv.fr/api/rna/v1',
        status: 'required',
      },
      {
        id: 'annual_filing',
        title: 'Annual filing',
        requirement:
          'Files the Comptes annuels with Journal Officiel and the préfecture each year. Associations above certain funding thresholds must publish annual accounts and appoint a commissaire aux comptes.',
        authority: 'Journal Officiel and the préfecture',
        sourceUrl: null,
        status: 'required',
      },
      {
        id: 'receipting',
        title: 'Donation receipts',
        requirement:
          'Issues its own reçu fiscal (Cerfa 11580) to donors. A French association issues a reçu fiscal on the Cerfa form. The form is prescribed, so this is a template to implement rather than adapt.',
        authority: null,
        sourceUrl: null,
        status: 'required',
      },
      {
        id: 'fundraising_comms',
        title: 'Fundraising contact',
        requirement:
          'Consent must be on file before a fundraising message is sent under GDPR with CNIL guidance. Withdrawals are honored within 10 days, and every message carries the organization’s physical postal address.',
        authority: 'GDPR with CNIL guidance',
        sourceUrl: null,
        status: 'required',
      },
      {
        id: 'money',
        title: 'Currency',
        requirement:
          'Reports and receipts in EUR. Mind Light does not carry gifts for this country yet, so giving happens through the organization’s own channels.',
        authority: null,
        sourceUrl: null,
        status: 'conditional',
      },
    ],
  },
  {
    code: 'DE',
    name: 'Germany',
    tier: 'attested_workspace',
    language: 'de-DE',
    currency: 'EUR',
    locale: 'de-DE',
    identityLabel: 'Vereinsregisternummer',
    identityShortLabel: 'VR-Nr.',
    identityMask: 'VR XXXXX',
    identityPattern: '^VR\\d{3,6}$',
    identityHelpText: 'The VR number from the Vereinsregister at your local Amtsgericht.',
    identityAuthority: 'Amtsgericht Vereinsregister',
    filingName: 'Freistellungsbescheid renewal',
    filingAuthority: 'Finanzamt',
    registryWired: false,
    grantsWired: false,
    railHeld: true,
    coverageLine:
      'Mind Light does not query the DZI Spenden-Siegel list (no central machine-readable register) yet, so identity here rests on document review rather than a lookup.',
    obligations: [
      {
        id: 'registration',
        title: 'Registration',
        requirement: 'Holds a Vereinsregisternummer, issued by Amtsgericht Vereinsregister.',
        authority: 'Amtsgericht Vereinsregister',
        sourceUrl: null,
        status: 'required',
      },
      {
        id: 'public_register',
        title: 'Public register',
        requirement:
          'Listed on the DZI Spenden-Siegel list (no central machine-readable register). Mind Light does not query this register yet, so identity here rests on document review.',
        authority: 'DZI Spenden-Siegel list (no central machine-readable register)',
        sourceUrl: 'https://www.dzi.de',
        status: 'required',
      },
      {
        id: 'annual_filing',
        title: 'Annual filing',
        requirement:
          'Files the Freistellungsbescheid renewal with Finanzamt each year. Tax-privileged status is confirmed periodically by the tax office rather than through a public annual return.',
        authority: 'Finanzamt',
        sourceUrl: null,
        status: 'required',
      },
      {
        id: 'receipting',
        title: 'Donation receipts',
        requirement:
          'Issues its own Zuwendungsbestätigung to donors. The prescribed donation confirmation follows an official template set by the Finanzministerium.',
        authority: null,
        sourceUrl: null,
        status: 'required',
      },
      {
        id: 'fundraising_comms',
        title: 'Fundraising contact',
        requirement:
          'Consent must be on file before a fundraising message is sent under GDPR with UWG. Withdrawals are honored within 10 days, and every message carries the organization’s physical postal address.',
        authority: 'GDPR with UWG',
        sourceUrl: null,
        status: 'required',
      },
      {
        id: 'money',
        title: 'Currency',
        requirement:
          'Reports and receipts in EUR. Mind Light does not carry gifts for this country yet, so giving happens through the organization’s own channels.',
        authority: null,
        sourceUrl: null,
        status: 'conditional',
      },
    ],
  },
  {
    code: 'ZA',
    name: 'South Africa',
    tier: 'attested_workspace',
    language: 'en-ZA',
    currency: 'ZAR',
    locale: 'en-ZA',
    identityLabel: 'NPO Registration Number',
    identityShortLabel: 'NPO No.',
    identityMask: 'XXX-XXX NPO',
    identityPattern: '^\\d{3}\\d{3}NPO$',
    identityHelpText:
      'The number issued by the Department of Social Development, shown as 123-456 NPO.',
    identityAuthority: 'Department of Social Development',
    filingName: 'Annual narrative and financial report',
    filingAuthority: 'Department of Social Development',
    registryWired: false,
    grantsWired: false,
    railHeld: true,
    coverageLine:
      'Mind Light does not query the DSD NPO register yet, so identity here rests on document review rather than a lookup.',
    obligations: [
      {
        id: 'registration',
        title: 'Registration',
        requirement: 'Holds a NPO Registration Number, issued by Department of Social Development.',
        authority: 'Department of Social Development',
        sourceUrl: null,
        status: 'required',
      },
      {
        id: 'public_register',
        title: 'Public register',
        requirement:
          'Listed on the DSD NPO register. Mind Light does not query this register yet, so identity here rests on document review.',
        authority: 'DSD NPO register',
        sourceUrl: 'https://www.npo.gov.za',
        status: 'required',
      },
      {
        id: 'annual_filing',
        title: 'Annual filing',
        requirement:
          'Files the Annual narrative and financial report with Department of Social Development each year. Section 18A receipting status is granted separately by SARS.',
        authority: 'Department of Social Development',
        sourceUrl: null,
        status: 'required',
      },
      {
        id: 'receipting',
        title: 'Donation receipts',
        requirement:
          'Issues its own Section 18A receipt to donors. Only organizations with SARS Section 18A approval may issue a deductible-donation receipt.',
        authority: null,
        sourceUrl: null,
        status: 'required',
      },
      {
        id: 'fundraising_comms',
        title: 'Fundraising contact',
        requirement:
          'We have not modelled the electronic marketing rules for South Africa, so Mind Light requires consent on file before any send. POPIA governs direct electronic marketing here and we have not modelled its rules. Sending is treated as consent-required until it is researched.',
        authority: null,
        sourceUrl: null,
        status: 'unestablished',
      },
      {
        id: 'money',
        title: 'Currency',
        requirement:
          'Reports and receipts in ZAR. Mind Light does not carry gifts for this country yet, so giving happens through the organization’s own channels.',
        authority: null,
        sourceUrl: null,
        status: 'conditional',
      },
    ],
  },
  {
    code: 'KE',
    name: 'Kenya',
    tier: 'attested_workspace',
    language: 'en-KE',
    currency: 'KES',
    locale: 'en-KE',
    identityLabel: 'NGO Registration Number',
    identityShortLabel: 'NGO No.',
    identityMask: null,
    identityPattern: '^[A-Z0-9./-]{6,32}$',
    identityHelpText: 'The registration number issued by the NGO Coordination Board.',
    identityAuthority: 'NGO Coordination Board',
    filingName: 'Annual report and audited accounts',
    filingAuthority: 'NGO Coordination Board',
    registryWired: false,
    grantsWired: false,
    railHeld: true,
    coverageLine:
      'Mind Light does not query the NGO Coordination Board register yet, so identity here rests on document review rather than a lookup.',
    obligations: [
      {
        id: 'registration',
        title: 'Registration',
        requirement: 'Holds a NGO Registration Number, issued by NGO Coordination Board.',
        authority: 'NGO Coordination Board',
        sourceUrl: null,
        status: 'required',
      },
      {
        id: 'public_register',
        title: 'Public register',
        requirement:
          'Listed on the NGO Coordination Board register. Mind Light does not query this register yet, so identity here rests on document review.',
        authority: 'NGO Coordination Board register',
        sourceUrl: 'https://ngobureau.go.ke',
        status: 'required',
      },
      {
        id: 'annual_filing',
        title: 'Annual filing',
        requirement:
          'Files the Annual report and audited accounts with NGO Coordination Board each year.',
        authority: 'NGO Coordination Board',
        sourceUrl: null,
        status: 'required',
      },
      {
        id: 'receipting',
        title: 'Donation receipts',
        requirement:
          'We have not modelled a donation receipt for Kenya. No deductible-gift receipting mechanic is modelled for Kenya.',
        authority: null,
        sourceUrl: null,
        status: 'unestablished',
      },
      {
        id: 'fundraising_comms',
        title: 'Fundraising contact',
        requirement:
          'We have not modelled the electronic marketing rules for Kenya, so Mind Light requires consent on file before any send. Kenya has a Data Protection Act with direct-marketing provisions we have not modelled. Sending is treated as consent-required.',
        authority: null,
        sourceUrl: null,
        status: 'unestablished',
      },
      {
        id: 'money',
        title: 'Currency',
        requirement:
          'Reports and receipts in KES. Mind Light does not carry gifts for this country yet, so giving happens through the organization’s own channels.',
        authority: null,
        sourceUrl: null,
        status: 'conditional',
      },
    ],
  },
  {
    code: 'NG',
    name: 'Nigeria',
    tier: 'attested_workspace',
    language: 'en-NG',
    currency: 'NGN',
    locale: 'en-NG',
    identityLabel: 'CAC Registration Number',
    identityShortLabel: 'RC No.',
    identityMask: 'RC XXXXXXX',
    identityPattern: '^(RC)?\\d{4,9}$',
    identityHelpText:
      'The RC number issued by the Corporate Affairs Commission for incorporated trustees.',
    identityAuthority: 'Corporate Affairs Commission',
    filingName: 'Annual return',
    filingAuthority: 'Corporate Affairs Commission',
    registryWired: false,
    grantsWired: false,
    railHeld: true,
    coverageLine:
      'Mind Light does not query the CAC public search yet, so identity here rests on document review rather than a lookup.',
    obligations: [
      {
        id: 'registration',
        title: 'Registration',
        requirement: 'Holds a CAC Registration Number, issued by Corporate Affairs Commission.',
        authority: 'Corporate Affairs Commission',
        sourceUrl: null,
        status: 'required',
      },
      {
        id: 'public_register',
        title: 'Public register',
        requirement:
          'Listed on the CAC public search. Mind Light does not query this register yet, so identity here rests on document review.',
        authority: 'CAC public search',
        sourceUrl: 'https://www.cac.gov.ng',
        status: 'required',
      },
      {
        id: 'annual_filing',
        title: 'Annual filing',
        requirement: 'Files the Annual return with Corporate Affairs Commission each year.',
        authority: 'Corporate Affairs Commission',
        sourceUrl: null,
        status: 'required',
      },
      {
        id: 'receipting',
        title: 'Donation receipts',
        requirement:
          'We have not modelled a donation receipt for Nigeria. No deductible-gift receipting mechanic is modelled for Nigeria.',
        authority: null,
        sourceUrl: null,
        status: 'unestablished',
      },
      {
        id: 'fundraising_comms',
        title: 'Fundraising contact',
        requirement:
          'We have not modelled the electronic marketing rules for Nigeria, so Mind Light requires consent on file before any send. The NDPA governs electronic marketing here and we have not modelled its rules. Sending is treated as consent-required.',
        authority: null,
        sourceUrl: null,
        status: 'unestablished',
      },
      {
        id: 'money',
        title: 'Currency',
        requirement:
          'Reports and receipts in NGN. Mind Light does not carry gifts for this country yet, so giving happens through the organization’s own channels.',
        authority: null,
        sourceUrl: null,
        status: 'conditional',
      },
    ],
  },
  {
    code: 'AU',
    name: 'Australia',
    tier: 'attested_workspace',
    language: 'en-AU',
    currency: 'AUD',
    locale: 'en-AU',
    identityLabel: 'Australian Business Number (ABN)',
    identityShortLabel: 'ABN',
    identityMask: 'XX XXX XXX XXX',
    identityPattern: '^\\d{11}$',
    identityHelpText: 'Eleven digits, shown on the ACNC register and on ABN Lookup.',
    identityAuthority: 'Australian Business Register and the ACNC',
    filingName: 'Annual Information Statement (AIS)',
    filingAuthority: 'Australian Charities and Not-for-profits Commission',
    registryWired: false,
    grantsWired: false,
    railHeld: true,
    coverageLine:
      'Mind Light does not query the ACNC register with ABN Lookup verification yet, so identity here rests on document review rather than a lookup.',
    obligations: [
      {
        id: 'registration',
        title: 'Registration',
        requirement:
          'Holds an Australian Business Number (ABN), issued by Australian Business Register and the ACNC.',
        authority: 'Australian Business Register and the ACNC',
        sourceUrl: null,
        status: 'required',
      },
      {
        id: 'public_register',
        title: 'Public register',
        requirement:
          'Listed on the ACNC register with ABN Lookup verification. Mind Light does not query this register yet, so identity here rests on document review.',
        authority: 'ACNC register with ABN Lookup verification',
        sourceUrl: 'https://abr.business.gov.au',
        status: 'required',
      },
      {
        id: 'annual_filing',
        title: 'Annual filing',
        requirement:
          'Files the Annual Information Statement (AIS) with Australian Charities and Not-for-profits Commission each year. Due within six months of the reporting period end. Financial reporting obligations scale with charity size.',
        authority: 'Australian Charities and Not-for-profits Commission',
        sourceUrl: null,
        status: 'required',
      },
      {
        id: 'receipting',
        title: 'Donation receipts',
        requirement:
          'Issues its own receipt for a deductible gift to donors. Only a charity endorsed as a Deductible Gift Recipient may issue a receipt for a tax-deductible gift. DGR endorsement is separate from ACNC registration, so charity status alone does not establish it.',
        authority: null,
        sourceUrl: null,
        status: 'required',
      },
      {
        id: 'fundraising_comms',
        title: 'Fundraising contact',
        requirement:
          'Consent must be on file before a fundraising message is sent under Spam Act 2003. Withdrawals are honored within 5 days, and every message carries the organization’s physical postal address.',
        authority: 'Spam Act 2003',
        sourceUrl: null,
        status: 'required',
      },
      {
        id: 'money',
        title: 'Currency',
        requirement:
          'Reports and receipts in AUD. Mind Light does not carry gifts for this country yet, so giving happens through the organization’s own channels.',
        authority: null,
        sourceUrl: null,
        status: 'conditional',
      },
    ],
  },
  {
    code: 'IN',
    name: 'India',
    tier: 'attested_workspace',
    language: 'en-IN',
    currency: 'INR',
    locale: 'en-IN',
    identityLabel: 'NGO Darpan Unique ID',
    identityShortLabel: 'Darpan ID',
    identityMask: null,
    identityPattern: '^[A-Z0-9/]{8,24}$',
    identityHelpText: 'The unique ID issued on the NITI Aayog NGO Darpan portal.',
    identityAuthority: 'NITI Aayog',
    filingName: 'Form 10B and income tax return',
    filingAuthority: 'Income Tax Department',
    registryWired: false,
    grantsWired: false,
    railHeld: true,
    coverageLine:
      'Mind Light does not query the NGO Darpan portal yet, so identity here rests on document review rather than a lookup.',
    obligations: [
      {
        id: 'registration',
        title: 'Registration',
        requirement: 'Holds a NGO Darpan Unique ID, issued by NITI Aayog.',
        authority: 'NITI Aayog',
        sourceUrl: null,
        status: 'required',
      },
      {
        id: 'public_register',
        title: 'Public register',
        requirement:
          'Listed on the NGO Darpan portal. Mind Light does not query this register yet, so identity here rests on document review.',
        authority: 'NGO Darpan portal',
        sourceUrl: 'https://ngodarpan.gov.in',
        status: 'required',
      },
      {
        id: 'annual_filing',
        title: 'Annual filing',
        requirement:
          'Files the Form 10B and income tax return with Income Tax Department each year. Sections 12A and 80G govern exemption and donor deduction respectively, and are renewed rather than granted once.',
        authority: 'Income Tax Department',
        sourceUrl: null,
        status: 'required',
      },
      {
        id: 'receipting',
        title: 'Donation receipts',
        requirement:
          'Issues its own 80G receipt to donors. Only an organization with a current 80G registration may issue a receipt supporting a donor deduction.',
        authority: null,
        sourceUrl: null,
        status: 'required',
      },
      {
        id: 'fundraising_comms',
        title: 'Fundraising contact',
        requirement:
          'We have not modelled the electronic marketing rules for India, so Mind Light requires consent on file before any send. The Digital Personal Data Protection Act governs consent here and we have not modelled its notice requirements. Sending is treated as consent-required.',
        authority: null,
        sourceUrl: null,
        status: 'unestablished',
      },
      {
        id: 'money',
        title: 'Currency',
        requirement:
          'Reports and receipts in INR. Mind Light does not carry gifts for this country yet, so giving happens through the organization’s own channels.',
        authority: null,
        sourceUrl: null,
        status: 'conditional',
      },
    ],
  },
  {
    code: 'JP',
    name: 'Japan',
    tier: 'attested_workspace',
    language: 'ja-JP',
    currency: 'JPY',
    locale: 'ja-JP',
    identityLabel: 'Corporate Number (法人番号)',
    identityShortLabel: 'Corporate No.',
    identityMask: 'XXXXXXXXXXXXX',
    identityPattern: '^\\d{13}$',
    identityHelpText:
      'Thirteen digits assigned to every registered corporation, including NPO corporations.',
    identityAuthority: 'National Tax Agency',
    filingName: 'Annual business report',
    filingAuthority: 'Prefectural government or the Cabinet Office',
    registryWired: false,
    grantsWired: false,
    railHeld: true,
    coverageLine:
      'Mind Light does not query the Cabinet Office NPO portal yet, so identity here rests on document review rather than a lookup.',
    obligations: [
      {
        id: 'registration',
        title: 'Registration',
        requirement: 'Holds a Corporate Number (法人番号), issued by National Tax Agency.',
        authority: 'National Tax Agency',
        sourceUrl: null,
        status: 'required',
      },
      {
        id: 'public_register',
        title: 'Public register',
        requirement:
          'Listed on the Cabinet Office NPO portal. Mind Light does not query this register yet, so identity here rests on document review.',
        authority: 'Cabinet Office NPO portal',
        sourceUrl: 'https://www.npo-homepage.go.jp',
        status: 'required',
      },
      {
        id: 'annual_filing',
        title: 'Annual filing',
        requirement:
          'Files the Annual business report with Prefectural government or the Cabinet Office each year. NPO corporations file business and financial reports with their supervising authority each year.',
        authority: 'Prefectural government or the Cabinet Office',
        sourceUrl: null,
        status: 'required',
      },
      {
        id: 'receipting',
        title: 'Donation receipts',
        requirement:
          'Issues its own donation receipt to donors. Donor deductibility depends on whether the organization holds certified (認定) status.',
        authority: null,
        sourceUrl: null,
        status: 'required',
      },
      {
        id: 'fundraising_comms',
        title: 'Fundraising contact',
        requirement:
          'We have not modelled the electronic marketing rules for Japan, so Mind Light requires consent on file before any send. Japan requires opt-in for advertising email under the Act on Specified Commercial Transactions and we have not modelled the detail. Sending is treated as consent-required.',
        authority: null,
        sourceUrl: null,
        status: 'unestablished',
      },
      {
        id: 'money',
        title: 'Currency',
        requirement:
          'Reports and receipts in JPY. Mind Light does not carry gifts for this country yet, so giving happens through the organization’s own channels.',
        authority: null,
        sourceUrl: null,
        status: 'conditional',
      },
    ],
  },
  {
    code: 'BR',
    name: 'Brazil',
    tier: 'attested_workspace',
    language: 'pt-BR',
    currency: 'BRL',
    locale: 'pt-BR',
    identityLabel: 'Cadastro Nacional da Pessoa Jurídica (CNPJ)',
    identityShortLabel: 'CNPJ',
    identityMask: 'XX.XXX.XXX/XXXX-XX',
    identityPattern: '^\\d{14}$',
    identityHelpText:
      'Fourteen digits, shown as XX.XXX.XXX/XXXX-XX on your Receita Federal registration.',
    identityAuthority: 'Receita Federal',
    filingName: 'ECF and annual accountability report',
    filingAuthority: 'Receita Federal',
    registryWired: false,
    grantsWired: false,
    railHeld: true,
    coverageLine:
      'Mind Light does not query the CNPJ open data (Receita Federal, with Brasil.IO as a bulk source) yet, so identity here rests on document review rather than a lookup.',
    obligations: [
      {
        id: 'registration',
        title: 'Registration',
        requirement:
          'Holds a Cadastro Nacional da Pessoa Jurídica (CNPJ), issued by Receita Federal.',
        authority: 'Receita Federal',
        sourceUrl: null,
        status: 'required',
      },
      {
        id: 'public_register',
        title: 'Public register',
        requirement:
          'Listed on the CNPJ open data (Receita Federal, with Brasil.IO as a bulk source). Mind Light does not query this register yet, so identity here rests on document review.',
        authority: 'CNPJ open data (Receita Federal, with Brasil.IO as a bulk source)',
        sourceUrl: 'https://www.gov.br/receitafederal',
        status: 'required',
      },
      {
        id: 'annual_filing',
        title: 'Annual filing',
        requirement:
          'Files the ECF and annual accountability report with Receita Federal each year. CEBAS certification, where held, carries additional sector-specific reporting.',
        authority: 'Receita Federal',
        sourceUrl: null,
        status: 'required',
      },
      {
        id: 'receipting',
        title: 'Donation receipts',
        requirement:
          'Issues its own recibo de doação to donors. Donor deductibility in Brazil is narrow and depends on the organization holding a specific certification, so a receipt is not automatically deductible.',
        authority: null,
        sourceUrl: null,
        status: 'required',
      },
      {
        id: 'fundraising_comms',
        title: 'Fundraising contact',
        requirement:
          'We have not modelled the electronic marketing rules for Brazil, so Mind Light requires consent on file before any send. LGPD governs consent and legitimate interest here and we have not modelled which basis applies to nonprofit outreach. Sending is treated as consent-required.',
        authority: null,
        sourceUrl: null,
        status: 'unestablished',
      },
      {
        id: 'money',
        title: 'Currency',
        requirement:
          'Reports and receipts in BRL. Mind Light does not carry gifts for this country yet, so giving happens through the organization’s own channels.',
        authority: null,
        sourceUrl: null,
        status: 'conditional',
      },
    ],
  },
  {
    code: 'GT',
    name: 'Guatemala',
    tier: 'attested_workspace',
    language: 'es-GT',
    currency: 'GTQ',
    locale: 'es-GT',
    identityLabel: 'Número de Identificación Tributaria (NIT)',
    identityShortLabel: 'NIT',
    identityMask: 'XXXXXXX-X',
    identityPattern: '^\\d{6,9}[0-9K]$',
    identityHelpText: 'Your NIT as issued by Superintendencia de Administración Tributaria.',
    identityAuthority: 'Superintendencia de Administración Tributaria',
    filingName: null,
    filingAuthority: null,
    registryWired: false,
    grantsWired: false,
    railHeld: true,
    coverageLine:
      'Mind Light does not query a public register for this country yet, so identity here rests on document review rather than a lookup.',
    obligations: [
      {
        id: 'registration',
        title: 'Registration',
        requirement:
          'Holds a Número de Identificación Tributaria (NIT), issued by Superintendencia de Administración Tributaria.',
        authority: 'Superintendencia de Administración Tributaria',
        sourceUrl: null,
        status: 'required',
      },
      {
        id: 'public_register',
        title: 'Public register',
        requirement:
          'We have not established a public register of nonprofits for this country, so there is no listing to verify against.',
        authority: null,
        sourceUrl: null,
        status: 'unestablished',
      },
      {
        id: 'annual_filing',
        title: 'Annual filing',
        requirement:
          "We have not established this country's annual return, so we name no filing instrument and no deadline.",
        authority: null,
        sourceUrl: null,
        status: 'unestablished',
      },
      {
        id: 'receipting',
        title: 'Donation receipts',
        requirement:
          'We have not modelled a donation receipt for Guatemala. No receipting mechanic is modelled for this jurisdiction. The organization issues its own acknowledgments outside the platform.',
        authority: null,
        sourceUrl: null,
        status: 'unestablished',
      },
      {
        id: 'fundraising_comms',
        title: 'Fundraising contact',
        requirement:
          'We have not modelled the electronic marketing rules for Guatemala, so Mind Light requires consent on file before any send. We have not modelled this jurisdiction’s electronic marketing rules, so every send requires consent on file. This fails closed on purpose.',
        authority: null,
        sourceUrl: null,
        status: 'unestablished',
      },
      {
        id: 'money',
        title: 'Currency',
        requirement:
          'Reports and receipts in GTQ. Mind Light does not carry gifts for this country yet, so giving happens through the organization’s own channels.',
        authority: null,
        sourceUrl: null,
        status: 'conditional',
      },
    ],
  },
  {
    code: 'HN',
    name: 'Honduras',
    tier: 'attested_workspace',
    language: 'es-HN',
    currency: 'HNL',
    locale: 'es-HN',
    identityLabel: 'Registro Tributario Nacional (RTN)',
    identityShortLabel: 'RTN',
    identityMask: 'XXXX-XXXX-XXXXX',
    identityPattern: '^\\d{13,14}$',
    identityHelpText: 'Your RTN as issued by Servicio de Administración de Rentas.',
    identityAuthority: 'Servicio de Administración de Rentas',
    filingName: null,
    filingAuthority: null,
    registryWired: false,
    grantsWired: false,
    railHeld: true,
    coverageLine:
      'Mind Light does not query a public register for this country yet, so identity here rests on document review rather than a lookup.',
    obligations: [
      {
        id: 'registration',
        title: 'Registration',
        requirement:
          'Holds a Registro Tributario Nacional (RTN), issued by Servicio de Administración de Rentas.',
        authority: 'Servicio de Administración de Rentas',
        sourceUrl: null,
        status: 'required',
      },
      {
        id: 'public_register',
        title: 'Public register',
        requirement:
          'We have not established a public register of nonprofits for this country, so there is no listing to verify against.',
        authority: null,
        sourceUrl: null,
        status: 'unestablished',
      },
      {
        id: 'annual_filing',
        title: 'Annual filing',
        requirement:
          "We have not established this country's annual return, so we name no filing instrument and no deadline.",
        authority: null,
        sourceUrl: null,
        status: 'unestablished',
      },
      {
        id: 'receipting',
        title: 'Donation receipts',
        requirement:
          'We have not modelled a donation receipt for Honduras. No receipting mechanic is modelled for this jurisdiction. The organization issues its own acknowledgments outside the platform.',
        authority: null,
        sourceUrl: null,
        status: 'unestablished',
      },
      {
        id: 'fundraising_comms',
        title: 'Fundraising contact',
        requirement:
          'We have not modelled the electronic marketing rules for Honduras, so Mind Light requires consent on file before any send. We have not modelled this jurisdiction’s electronic marketing rules, so every send requires consent on file. This fails closed on purpose.',
        authority: null,
        sourceUrl: null,
        status: 'unestablished',
      },
      {
        id: 'money',
        title: 'Currency',
        requirement:
          'Reports and receipts in HNL. Mind Light does not carry gifts for this country yet, so giving happens through the organization’s own channels.',
        authority: null,
        sourceUrl: null,
        status: 'conditional',
      },
    ],
  },
  {
    code: 'SV',
    name: 'El Salvador',
    tier: 'attested_workspace',
    language: 'es-SV',
    currency: 'USD',
    locale: 'es-SV',
    identityLabel: 'Número de Identificación Tributaria (NIT)',
    identityShortLabel: 'NIT',
    identityMask: 'XXXX-XXXXXX-XXX-X',
    identityPattern: '^\\d{14}$',
    identityHelpText: 'Your NIT as issued by Ministerio de Hacienda.',
    identityAuthority: 'Ministerio de Hacienda',
    filingName: null,
    filingAuthority: null,
    registryWired: false,
    grantsWired: false,
    railHeld: true,
    coverageLine:
      'Mind Light does not query a public register for this country yet, so identity here rests on document review rather than a lookup.',
    obligations: [
      {
        id: 'registration',
        title: 'Registration',
        requirement:
          'Holds a Número de Identificación Tributaria (NIT), issued by Ministerio de Hacienda.',
        authority: 'Ministerio de Hacienda',
        sourceUrl: null,
        status: 'required',
      },
      {
        id: 'public_register',
        title: 'Public register',
        requirement:
          'We have not established a public register of nonprofits for this country, so there is no listing to verify against.',
        authority: null,
        sourceUrl: null,
        status: 'unestablished',
      },
      {
        id: 'annual_filing',
        title: 'Annual filing',
        requirement:
          "We have not established this country's annual return, so we name no filing instrument and no deadline.",
        authority: null,
        sourceUrl: null,
        status: 'unestablished',
      },
      {
        id: 'receipting',
        title: 'Donation receipts',
        requirement:
          'We have not modelled a donation receipt for El Salvador. No receipting mechanic is modelled for this jurisdiction. The organization issues its own acknowledgments outside the platform.',
        authority: null,
        sourceUrl: null,
        status: 'unestablished',
      },
      {
        id: 'fundraising_comms',
        title: 'Fundraising contact',
        requirement:
          'We have not modelled the electronic marketing rules for El Salvador, so Mind Light requires consent on file before any send. We have not modelled this jurisdiction’s electronic marketing rules, so every send requires consent on file. This fails closed on purpose.',
        authority: null,
        sourceUrl: null,
        status: 'unestablished',
      },
      {
        id: 'money',
        title: 'Currency',
        requirement:
          'Reports and receipts in USD. Mind Light does not carry gifts for this country yet, so giving happens through the organization’s own channels.',
        authority: null,
        sourceUrl: null,
        status: 'conditional',
      },
    ],
  },
  {
    code: 'NI',
    name: 'Nicaragua',
    tier: 'attested_workspace',
    language: 'es-NI',
    currency: 'NIO',
    locale: 'es-NI',
    identityLabel: 'Registro Único del Contribuyente (RUC)',
    identityShortLabel: 'RUC',
    identityMask: null,
    identityPattern: '^[A-Z0-9]{13,14}$',
    identityHelpText: 'Your RUC as issued by Dirección General de Ingresos.',
    identityAuthority: 'Dirección General de Ingresos',
    filingName: null,
    filingAuthority: null,
    registryWired: false,
    grantsWired: false,
    railHeld: true,
    coverageLine:
      'Mind Light does not query a public register for this country yet, so identity here rests on document review rather than a lookup.',
    obligations: [
      {
        id: 'registration',
        title: 'Registration',
        requirement:
          'Holds a Registro Único del Contribuyente (RUC), issued by Dirección General de Ingresos.',
        authority: 'Dirección General de Ingresos',
        sourceUrl: null,
        status: 'required',
      },
      {
        id: 'public_register',
        title: 'Public register',
        requirement:
          'We have not established a public register of nonprofits for this country, so there is no listing to verify against.',
        authority: null,
        sourceUrl: null,
        status: 'unestablished',
      },
      {
        id: 'annual_filing',
        title: 'Annual filing',
        requirement:
          "We have not established this country's annual return, so we name no filing instrument and no deadline.",
        authority: null,
        sourceUrl: null,
        status: 'unestablished',
      },
      {
        id: 'receipting',
        title: 'Donation receipts',
        requirement:
          'We have not modelled a donation receipt for Nicaragua. No receipting mechanic is modelled for this jurisdiction. The organization issues its own acknowledgments outside the platform.',
        authority: null,
        sourceUrl: null,
        status: 'unestablished',
      },
      {
        id: 'fundraising_comms',
        title: 'Fundraising contact',
        requirement:
          'We have not modelled the electronic marketing rules for Nicaragua, so Mind Light requires consent on file before any send. We have not modelled this jurisdiction’s electronic marketing rules, so every send requires consent on file. This fails closed on purpose.',
        authority: null,
        sourceUrl: null,
        status: 'unestablished',
      },
      {
        id: 'money',
        title: 'Currency',
        requirement:
          'Reports and receipts in NIO. Mind Light does not carry gifts for this country yet, so giving happens through the organization’s own channels.',
        authority: null,
        sourceUrl: null,
        status: 'conditional',
      },
    ],
  },
  {
    code: 'CR',
    name: 'Costa Rica',
    tier: 'attested_workspace',
    language: 'es-CR',
    currency: 'CRC',
    locale: 'es-CR',
    identityLabel: 'Cédula Jurídica',
    identityShortLabel: 'Cédula',
    identityMask: 'X-XXX-XXXXXX',
    identityPattern: '^\\d{10}$',
    identityHelpText: 'Your Cédula as issued by Registro Nacional.',
    identityAuthority: 'Registro Nacional',
    filingName: null,
    filingAuthority: null,
    registryWired: false,
    grantsWired: false,
    railHeld: true,
    coverageLine:
      'Mind Light does not query a public register for this country yet, so identity here rests on document review rather than a lookup.',
    obligations: [
      {
        id: 'registration',
        title: 'Registration',
        requirement: 'Holds a Cédula Jurídica, issued by Registro Nacional.',
        authority: 'Registro Nacional',
        sourceUrl: null,
        status: 'required',
      },
      {
        id: 'public_register',
        title: 'Public register',
        requirement:
          'We have not established a public register of nonprofits for this country, so there is no listing to verify against.',
        authority: null,
        sourceUrl: null,
        status: 'unestablished',
      },
      {
        id: 'annual_filing',
        title: 'Annual filing',
        requirement:
          "We have not established this country's annual return, so we name no filing instrument and no deadline.",
        authority: null,
        sourceUrl: null,
        status: 'unestablished',
      },
      {
        id: 'receipting',
        title: 'Donation receipts',
        requirement:
          'We have not modelled a donation receipt for Costa Rica. No receipting mechanic is modelled for this jurisdiction. The organization issues its own acknowledgments outside the platform.',
        authority: null,
        sourceUrl: null,
        status: 'unestablished',
      },
      {
        id: 'fundraising_comms',
        title: 'Fundraising contact',
        requirement:
          'We have not modelled the electronic marketing rules for Costa Rica, so Mind Light requires consent on file before any send. We have not modelled this jurisdiction’s electronic marketing rules, so every send requires consent on file. This fails closed on purpose.',
        authority: null,
        sourceUrl: null,
        status: 'unestablished',
      },
      {
        id: 'money',
        title: 'Currency',
        requirement:
          'Reports and receipts in CRC. Mind Light does not carry gifts for this country yet, so giving happens through the organization’s own channels.',
        authority: null,
        sourceUrl: null,
        status: 'conditional',
      },
    ],
  },
  {
    code: 'PA',
    name: 'Panama',
    tier: 'attested_workspace',
    language: 'es-PA',
    currency: 'PAB',
    locale: 'es-PA',
    identityLabel: 'Registro Único de Contribuyente (RUC)',
    identityShortLabel: 'RUC',
    identityMask: null,
    identityPattern: '^[A-Z0-9]{6,20}$',
    identityHelpText: 'Your RUC as issued by Dirección General de Ingresos.',
    identityAuthority: 'Dirección General de Ingresos',
    filingName: null,
    filingAuthority: null,
    registryWired: false,
    grantsWired: false,
    railHeld: true,
    coverageLine:
      'Mind Light does not query a public register for this country yet, so identity here rests on document review rather than a lookup.',
    obligations: [
      {
        id: 'registration',
        title: 'Registration',
        requirement:
          'Holds a Registro Único de Contribuyente (RUC), issued by Dirección General de Ingresos.',
        authority: 'Dirección General de Ingresos',
        sourceUrl: null,
        status: 'required',
      },
      {
        id: 'public_register',
        title: 'Public register',
        requirement:
          'We have not established a public register of nonprofits for this country, so there is no listing to verify against.',
        authority: null,
        sourceUrl: null,
        status: 'unestablished',
      },
      {
        id: 'annual_filing',
        title: 'Annual filing',
        requirement:
          "We have not established this country's annual return, so we name no filing instrument and no deadline.",
        authority: null,
        sourceUrl: null,
        status: 'unestablished',
      },
      {
        id: 'receipting',
        title: 'Donation receipts',
        requirement:
          'We have not modelled a donation receipt for Panama. No receipting mechanic is modelled for this jurisdiction. The organization issues its own acknowledgments outside the platform.',
        authority: null,
        sourceUrl: null,
        status: 'unestablished',
      },
      {
        id: 'fundraising_comms',
        title: 'Fundraising contact',
        requirement:
          'We have not modelled the electronic marketing rules for Panama, so Mind Light requires consent on file before any send. We have not modelled this jurisdiction’s electronic marketing rules, so every send requires consent on file. This fails closed on purpose.',
        authority: null,
        sourceUrl: null,
        status: 'unestablished',
      },
      {
        id: 'money',
        title: 'Currency',
        requirement:
          'Reports and receipts in PAB. Mind Light does not carry gifts for this country yet, so giving happens through the organization’s own channels.',
        authority: null,
        sourceUrl: null,
        status: 'conditional',
      },
    ],
  },
  {
    code: 'BZ',
    name: 'Belize',
    tier: 'attested_workspace',
    language: 'en-BZ',
    currency: 'BZD',
    locale: 'en-BZ',
    identityLabel: 'Taxpayer Identification Number (TIN)',
    identityShortLabel: 'TIN',
    identityMask: 'XXXXXX',
    identityPattern: '^\\d{6,9}$',
    identityHelpText: 'Your TIN as issued by Belize Tax Service.',
    identityAuthority: 'Belize Tax Service',
    filingName: null,
    filingAuthority: null,
    registryWired: false,
    grantsWired: false,
    railHeld: true,
    coverageLine:
      'Mind Light does not query a public register for this country yet, so identity here rests on document review rather than a lookup.',
    obligations: [
      {
        id: 'registration',
        title: 'Registration',
        requirement: 'Holds a Taxpayer Identification Number (TIN), issued by Belize Tax Service.',
        authority: 'Belize Tax Service',
        sourceUrl: null,
        status: 'required',
      },
      {
        id: 'public_register',
        title: 'Public register',
        requirement:
          'We have not established a public register of nonprofits for this country, so there is no listing to verify against.',
        authority: null,
        sourceUrl: null,
        status: 'unestablished',
      },
      {
        id: 'annual_filing',
        title: 'Annual filing',
        requirement:
          "We have not established this country's annual return, so we name no filing instrument and no deadline.",
        authority: null,
        sourceUrl: null,
        status: 'unestablished',
      },
      {
        id: 'receipting',
        title: 'Donation receipts',
        requirement:
          'We have not modelled a donation receipt for Belize. No receipting mechanic is modelled for this jurisdiction. The organization issues its own acknowledgments outside the platform.',
        authority: null,
        sourceUrl: null,
        status: 'unestablished',
      },
      {
        id: 'fundraising_comms',
        title: 'Fundraising contact',
        requirement:
          'We have not modelled the electronic marketing rules for Belize, so Mind Light requires consent on file before any send. We have not modelled this jurisdiction’s electronic marketing rules, so every send requires consent on file. This fails closed on purpose.',
        authority: null,
        sourceUrl: null,
        status: 'unestablished',
      },
      {
        id: 'money',
        title: 'Currency',
        requirement:
          'Reports and receipts in BZD. Mind Light does not carry gifts for this country yet, so giving happens through the organization’s own channels.',
        authority: null,
        sourceUrl: null,
        status: 'conditional',
      },
    ],
  },
] as const);

/**
 * The country code placeholder inside UNKNOWN_JURISDICTION_TEMPLATE. A consumer
 * synthesizing a fallback profile replaces every occurrence with the real code.
 */
export const UNKNOWN_JURISDICTION_CODE_TOKEN = '__UNKNOWN_CODE__' as const;

/**
 * Obligations and coverage for a country the registry does not cover, derived
 * from the same server function as every real profile so the browser never
 * authors regulatory prose of its own.
 */
export const UNKNOWN_JURISDICTION_TEMPLATE: {
  readonly coverageLine: string;
  readonly obligations: readonly ClientJurisdictionObligation[];
} = Object.freeze({
  coverageLine:
    'Mind Light does not query a public register for this country yet, so identity here rests on document review rather than a lookup.',
  obligations: [
    {
      id: 'registration',
      title: 'Registration',
      requirement:
        'Holds a Registration or tax identification number, issued by National registration authority.',
      authority: 'National registration authority',
      sourceUrl: null,
      status: 'required',
    },
    {
      id: 'public_register',
      title: 'Public register',
      requirement:
        'We have not established a public register of nonprofits for this country, so there is no listing to verify against.',
      authority: null,
      sourceUrl: null,
      status: 'unestablished',
    },
    {
      id: 'annual_filing',
      title: 'Annual filing',
      requirement:
        "We have not established this country's annual return, so we name no filing instrument and no deadline.",
      authority: null,
      sourceUrl: null,
      status: 'unestablished',
    },
    {
      id: 'receipting',
      title: 'Donation receipts',
      requirement:
        'We have not modelled a donation receipt for Unrecognized jurisdiction (__UNKNOWN_CODE__). No receipting mechanic is modelled for this jurisdiction.',
      authority: null,
      sourceUrl: null,
      status: 'unestablished',
    },
    {
      id: 'fundraising_comms',
      title: 'Fundraising contact',
      requirement:
        "We have not modelled the electronic marketing rules for Unrecognized jurisdiction (__UNKNOWN_CODE__), so Mind Light requires consent on file before any send. We have not modelled this jurisdiction's electronic marketing rules, so every send requires consent on file. This fails closed on purpose.",
      authority: null,
      sourceUrl: null,
      status: 'unestablished',
    },
    {
      id: 'money',
      title: 'Currency',
      requirement:
        'Reports and receipts in XXX. Mind Light does not carry gifts for this country yet, so giving happens through the organization’s own channels.',
      authority: null,
      sourceUrl: null,
      status: 'conditional',
    },
  ],
} as const);

/**
 * ISO 4217 fallback for a country the registry does not cover. Generated from
 * the same table the server uses so the browser never authors a third copy.
 */
export const ISO_MONEY_BY_COUNTRY: Readonly<
  Record<string, { readonly currency: string; readonly locale: string }>
> = Object.freeze({
  AD: { currency: 'EUR', locale: 'en' },
  AE: { currency: 'AED', locale: 'en' },
  AF: { currency: 'AFN', locale: 'en' },
  AG: { currency: 'XCD', locale: 'en' },
  AI: { currency: 'XCD', locale: 'en' },
  AL: { currency: 'ALL', locale: 'en' },
  AM: { currency: 'AMD', locale: 'en' },
  AO: { currency: 'AOA', locale: 'en' },
  AR: { currency: 'ARS', locale: 'en' },
  AS: { currency: 'USD', locale: 'en' },
  AT: { currency: 'EUR', locale: 'en' },
  AU: { currency: 'AUD', locale: 'en-AU' },
  AW: { currency: 'AWG', locale: 'en' },
  AZ: { currency: 'AZN', locale: 'en' },
  BA: { currency: 'BAM', locale: 'en' },
  BB: { currency: 'BBD', locale: 'en' },
  BD: { currency: 'BDT', locale: 'en' },
  BE: { currency: 'EUR', locale: 'en' },
  BF: { currency: 'XOF', locale: 'en' },
  BG: { currency: 'BGN', locale: 'en' },
  BH: { currency: 'BHD', locale: 'en' },
  BI: { currency: 'BIF', locale: 'en' },
  BJ: { currency: 'XOF', locale: 'en' },
  BL: { currency: 'EUR', locale: 'en' },
  BM: { currency: 'BMD', locale: 'en' },
  BN: { currency: 'BND', locale: 'en' },
  BO: { currency: 'BOB', locale: 'en' },
  BQ: { currency: 'USD', locale: 'en' },
  BR: { currency: 'BRL', locale: 'pt-BR' },
  BS: { currency: 'BSD', locale: 'en' },
  BT: { currency: 'BTN', locale: 'en' },
  BW: { currency: 'BWP', locale: 'en' },
  BY: { currency: 'BYN', locale: 'en' },
  BZ: { currency: 'BZD', locale: 'en' },
  CA: { currency: 'CAD', locale: 'en-CA' },
  CC: { currency: 'AUD', locale: 'en' },
  CD: { currency: 'CDF', locale: 'en' },
  CF: { currency: 'XAF', locale: 'en' },
  CG: { currency: 'XAF', locale: 'en' },
  CH: { currency: 'CHF', locale: 'en' },
  CI: { currency: 'XOF', locale: 'en' },
  CK: { currency: 'NZD', locale: 'en' },
  CL: { currency: 'CLP', locale: 'en' },
  CM: { currency: 'XAF', locale: 'en' },
  CN: { currency: 'CNY', locale: 'en' },
  CO: { currency: 'COP', locale: 'en' },
  CR: { currency: 'CRC', locale: 'en' },
  CU: { currency: 'CUP', locale: 'en' },
  CV: { currency: 'CVE', locale: 'en' },
  CW: { currency: 'ANG', locale: 'en' },
  CY: { currency: 'EUR', locale: 'en' },
  CZ: { currency: 'CZK', locale: 'en' },
  DE: { currency: 'EUR', locale: 'de-DE' },
  DJ: { currency: 'DJF', locale: 'en' },
  DK: { currency: 'DKK', locale: 'en' },
  DM: { currency: 'XCD', locale: 'en' },
  DO: { currency: 'DOP', locale: 'en' },
  DZ: { currency: 'DZD', locale: 'en' },
  EC: { currency: 'USD', locale: 'en' },
  EE: { currency: 'EUR', locale: 'en' },
  EG: { currency: 'EGP', locale: 'en' },
  EH: { currency: 'MAD', locale: 'en' },
  ER: { currency: 'ERN', locale: 'en' },
  ES: { currency: 'EUR', locale: 'es-ES' },
  ET: { currency: 'ETB', locale: 'en' },
  FI: { currency: 'EUR', locale: 'en' },
  FJ: { currency: 'FJD', locale: 'en' },
  FK: { currency: 'FKP', locale: 'en' },
  FM: { currency: 'USD', locale: 'en' },
  FO: { currency: 'DKK', locale: 'en' },
  FR: { currency: 'EUR', locale: 'fr-FR' },
  GA: { currency: 'XAF', locale: 'en' },
  GB: { currency: 'GBP', locale: 'en-GB' },
  GD: { currency: 'XCD', locale: 'en' },
  GE: { currency: 'GEL', locale: 'en' },
  GF: { currency: 'EUR', locale: 'en' },
  GG: { currency: 'GBP', locale: 'en' },
  GH: { currency: 'GHS', locale: 'en' },
  GI: { currency: 'GIP', locale: 'en' },
  GL: { currency: 'DKK', locale: 'en' },
  GM: { currency: 'GMD', locale: 'en' },
  GN: { currency: 'GNF', locale: 'en' },
  GP: { currency: 'EUR', locale: 'en' },
  GQ: { currency: 'XAF', locale: 'en' },
  GR: { currency: 'EUR', locale: 'en' },
  GT: { currency: 'GTQ', locale: 'en' },
  GU: { currency: 'USD', locale: 'en' },
  GW: { currency: 'XOF', locale: 'en' },
  GY: { currency: 'GYD', locale: 'en' },
  HK: { currency: 'HKD', locale: 'en' },
  HN: { currency: 'HNL', locale: 'en' },
  HR: { currency: 'EUR', locale: 'en' },
  HT: { currency: 'HTG', locale: 'en' },
  HU: { currency: 'HUF', locale: 'en' },
  ID: { currency: 'IDR', locale: 'en' },
  IE: { currency: 'EUR', locale: 'en-IE' },
  IL: { currency: 'ILS', locale: 'en' },
  IM: { currency: 'GBP', locale: 'en' },
  IN: { currency: 'INR', locale: 'en-IN' },
  IO: { currency: 'USD', locale: 'en' },
  IQ: { currency: 'IQD', locale: 'en' },
  IR: { currency: 'IRR', locale: 'en' },
  IS: { currency: 'ISK', locale: 'en' },
  IT: { currency: 'EUR', locale: 'it-IT' },
  JE: { currency: 'GBP', locale: 'en' },
  JM: { currency: 'JMD', locale: 'en' },
  JO: { currency: 'JOD', locale: 'en' },
  JP: { currency: 'JPY', locale: 'ja-JP' },
  KE: { currency: 'KES', locale: 'en-KE' },
  KG: { currency: 'KGS', locale: 'en' },
  KH: { currency: 'KHR', locale: 'en' },
  KI: { currency: 'AUD', locale: 'en' },
  KM: { currency: 'KMF', locale: 'en' },
  KN: { currency: 'XCD', locale: 'en' },
  KP: { currency: 'KPW', locale: 'en' },
  KR: { currency: 'KRW', locale: 'en' },
  KW: { currency: 'KWD', locale: 'en' },
  KY: { currency: 'KYD', locale: 'en' },
  KZ: { currency: 'KZT', locale: 'en' },
  LA: { currency: 'LAK', locale: 'en' },
  LB: { currency: 'LBP', locale: 'en' },
  LC: { currency: 'XCD', locale: 'en' },
  LI: { currency: 'CHF', locale: 'en' },
  LK: { currency: 'LKR', locale: 'en' },
  LR: { currency: 'LRD', locale: 'en' },
  LS: { currency: 'LSL', locale: 'en' },
  LT: { currency: 'EUR', locale: 'en' },
  LU: { currency: 'EUR', locale: 'en' },
  LV: { currency: 'EUR', locale: 'en' },
  LY: { currency: 'LYD', locale: 'en' },
  MA: { currency: 'MAD', locale: 'en' },
  MC: { currency: 'EUR', locale: 'en' },
  MD: { currency: 'MDL', locale: 'en' },
  ME: { currency: 'EUR', locale: 'en' },
  MF: { currency: 'EUR', locale: 'en' },
  MG: { currency: 'MGA', locale: 'en' },
  MH: { currency: 'USD', locale: 'en' },
  MK: { currency: 'MKD', locale: 'en' },
  ML: { currency: 'XOF', locale: 'en' },
  MM: { currency: 'MMK', locale: 'en' },
  MN: { currency: 'MNT', locale: 'en' },
  MO: { currency: 'MOP', locale: 'en' },
  MP: { currency: 'USD', locale: 'en' },
  MQ: { currency: 'EUR', locale: 'en' },
  MR: { currency: 'MRU', locale: 'en' },
  MS: { currency: 'XCD', locale: 'en' },
  MT: { currency: 'EUR', locale: 'en' },
  MU: { currency: 'MUR', locale: 'en' },
  MV: { currency: 'MVR', locale: 'en' },
  MW: { currency: 'MWK', locale: 'en' },
  MX: { currency: 'MXN', locale: 'es-MX' },
  MY: { currency: 'MYR', locale: 'en' },
  MZ: { currency: 'MZN', locale: 'en' },
  NA: { currency: 'NAD', locale: 'en' },
  NC: { currency: 'XPF', locale: 'en' },
  NE: { currency: 'XOF', locale: 'en' },
  NF: { currency: 'AUD', locale: 'en' },
  NG: { currency: 'NGN', locale: 'en-NG' },
  NI: { currency: 'NIO', locale: 'en' },
  NL: { currency: 'EUR', locale: 'nl-NL' },
  NO: { currency: 'NOK', locale: 'en' },
  NP: { currency: 'NPR', locale: 'en' },
  NR: { currency: 'AUD', locale: 'en' },
  NU: { currency: 'NZD', locale: 'en' },
  NZ: { currency: 'NZD', locale: 'en-NZ' },
  OM: { currency: 'OMR', locale: 'en' },
  PA: { currency: 'USD', locale: 'en' },
  PE: { currency: 'PEN', locale: 'en' },
  PF: { currency: 'XPF', locale: 'en' },
  PG: { currency: 'PGK', locale: 'en' },
  PH: { currency: 'PHP', locale: 'en' },
  PK: { currency: 'PKR', locale: 'en' },
  PL: { currency: 'PLN', locale: 'en' },
  PM: { currency: 'EUR', locale: 'en' },
  PN: { currency: 'NZD', locale: 'en' },
  PR: { currency: 'USD', locale: 'en' },
  PS: { currency: 'ILS', locale: 'en' },
  PT: { currency: 'EUR', locale: 'pt-PT' },
  PW: { currency: 'USD', locale: 'en' },
  PY: { currency: 'PYG', locale: 'en' },
  QA: { currency: 'QAR', locale: 'en' },
  RE: { currency: 'EUR', locale: 'en' },
  RO: { currency: 'RON', locale: 'en' },
  RS: { currency: 'RSD', locale: 'en' },
  RU: { currency: 'RUB', locale: 'en' },
  RW: { currency: 'RWF', locale: 'en' },
  SA: { currency: 'SAR', locale: 'en' },
  SB: { currency: 'SBD', locale: 'en' },
  SC: { currency: 'SCR', locale: 'en' },
  SD: { currency: 'SDG', locale: 'en' },
  SE: { currency: 'SEK', locale: 'en' },
  SG: { currency: 'SGD', locale: 'en' },
  SH: { currency: 'SHP', locale: 'en' },
  SI: { currency: 'EUR', locale: 'en' },
  SJ: { currency: 'NOK', locale: 'en' },
  SK: { currency: 'EUR', locale: 'en' },
  SL: { currency: 'SLE', locale: 'en' },
  SM: { currency: 'EUR', locale: 'en' },
  SN: { currency: 'XOF', locale: 'en' },
  SO: { currency: 'SOS', locale: 'en' },
  SR: { currency: 'SRD', locale: 'en' },
  SS: { currency: 'SSP', locale: 'en' },
  ST: { currency: 'STN', locale: 'en' },
  SV: { currency: 'USD', locale: 'en' },
  SX: { currency: 'ANG', locale: 'en' },
  SY: { currency: 'SYP', locale: 'en' },
  SZ: { currency: 'SZL', locale: 'en' },
  TC: { currency: 'USD', locale: 'en' },
  TD: { currency: 'XAF', locale: 'en' },
  TF: { currency: 'EUR', locale: 'en' },
  TG: { currency: 'XOF', locale: 'en' },
  TH: { currency: 'THB', locale: 'en' },
  TJ: { currency: 'TJS', locale: 'en' },
  TK: { currency: 'NZD', locale: 'en' },
  TL: { currency: 'USD', locale: 'en' },
  TM: { currency: 'TMT', locale: 'en' },
  TN: { currency: 'TND', locale: 'en' },
  TO: { currency: 'TOP', locale: 'en' },
  TR: { currency: 'TRY', locale: 'en' },
  TT: { currency: 'TTD', locale: 'en' },
  TV: { currency: 'AUD', locale: 'en' },
  TW: { currency: 'TWD', locale: 'en' },
  TZ: { currency: 'TZS', locale: 'en' },
  UA: { currency: 'UAH', locale: 'en' },
  UG: { currency: 'UGX', locale: 'en' },
  UM: { currency: 'USD', locale: 'en' },
  US: { currency: 'USD', locale: 'en-US' },
  UY: { currency: 'UYU', locale: 'en' },
  UZ: { currency: 'UZS', locale: 'en' },
  VA: { currency: 'EUR', locale: 'en' },
  VC: { currency: 'XCD', locale: 'en' },
  VE: { currency: 'VES', locale: 'en' },
  VG: { currency: 'USD', locale: 'en' },
  VI: { currency: 'USD', locale: 'en' },
  VN: { currency: 'VND', locale: 'en' },
  VU: { currency: 'VUV', locale: 'en' },
  WF: { currency: 'XPF', locale: 'en' },
  WS: { currency: 'WST', locale: 'en' },
  YE: { currency: 'YER', locale: 'en' },
  YT: { currency: 'EUR', locale: 'en' },
  ZA: { currency: 'ZAR', locale: 'en-ZA' },
  ZM: { currency: 'ZMW', locale: 'en' },
  ZW: { currency: 'ZWG', locale: 'en' },
} as const);
