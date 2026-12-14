/**
 * Europe, Middle East and Africa jurisdiction profiles (Edge / Deno runtime).
 *
 * TWO THINGS TO NOTICE, because both are load-bearing product facts rather than
 * data-entry details:
 *
 * 1. THE UNITED KINGDOM CHANGES THE GIVING MECHANIC, not just the receipt
 *    wording. A UK charity does not hand the donor a deductible-gift receipt;
 *    it collects a Gift Aid declaration and reclaims basic-rate tax from HMRC
 *    itself. So `receipting.instrument` is null and the note carries the real
 *    mechanic. Porting the US receipt engine to the UK would produce a document
 *    that means nothing to anybody.
 *
 * 2. SEVERAL REGIMES ARE HONESTLY MARKED `unresearched`. South Africa has
 *    POPIA, Kenya has a Data Protection Act, Nigeria has the NDPA. We know they
 *    exist; we have not modelled their direct-marketing rules. Rather than
 *    guessing at an opt-out posture, these carry `model: 'opt_in'`, which fails
 *    closed, plus a note naming the statute to research. Guessing opt-out is
 *    how a platform ships a violation on someone else's behalf.
 */

import { jurisdiction, type JurisdictionProfile } from '../jurisdictionTypes.ts';

export const EMEA_JURISDICTIONS: readonly JurisdictionProfile[] = [
  jurisdiction('GB', {
    name: 'United Kingdom',
    declaredTier: 'verified_giving',
    language: 'en-GB',
    money: { currency: 'GBP', locale: 'en-GB' },
    identity: {
      label: 'Charity Registration Number',
      shortLabel: 'Charity No.',
      mask: 'XXXXXXX',
      pattern: '^\\d{6,8}$',
      helpText:
        'Six to eight digits from the Charity Commission register. Scottish and Northern Irish charities use OSCR and CCNI numbers instead.',
      authority: 'Charity Commission for England and Wales',
    },
    registry: {
      name: 'Charity Commission register API, with CharityBase as fallback',
      kind: 'api',
      url: 'https://api.charitycommission.gov.uk/register/api',
      wired: false,
    },
    filing: {
      name: 'Annual Return',
      authority: 'Charity Commission',
      note: 'Filed within 10 months of the financial year end. Thresholds determine whether accounts need independent examination or audit.',
    },
    rail: 'held',
    receipting: {
      issuer: 'organization',
      instrument: null,
      note: 'The UK has no donor tax receipt. The charity collects a Gift Aid declaration and reclaims basic-rate tax from HMRC directly, which makes Gift Aid a giving mechanic to build, not a receipt template to translate.',
    },
    comms: {
      regime: 'uk_gdpr_pecr',
      law: 'UK GDPR and PECR',
      model: 'opt_in',
      impliedConsentMonths: null,
      inquiryConsentMonths: null,
      unsubscribeHonorDays: 10,
      requiresPhysicalAddress: true,
      note: 'Electronic marketing to individuals needs consent under PECR, and the lawful basis plus the consent record are required under UK GDPR. A withdrawal must be actioned without undue delay.',
    },
    grants: {
      wired: false,
      portals: ['GOV.UK funding finder', 'National Lottery Community Fund'],
      note: 'No UK source is in the live registry yet.',
    },
    addressFormat: '{street}, {city}, {postcode}',
    timezone: 'Europe/London',
  }),

  jurisdiction('FR', {
    name: 'France',
    declaredTier: 'verified_workspace',
    language: 'fr-FR',
    money: { currency: 'EUR', locale: 'fr-FR' },
    identity: {
      label: 'Numéro RNA (Répertoire National des Associations)',
      shortLabel: 'RNA',
      mask: 'WXXXXXXXXX',
      pattern: '^W\\d{9}$',
      helpText: 'The letter W followed by nine digits, issued when the association is declared.',
      authority: 'Répertoire National des Associations',
    },
    registry: {
      name: 'RNA open API (entreprise.data.gouv.fr)',
      kind: 'api',
      url: 'https://entreprise.data.gouv.fr/api/rna/v1',
      wired: false,
    },
    filing: {
      name: 'Comptes annuels',
      authority: 'Journal Officiel and the préfecture',
      note: 'Associations above certain funding thresholds must publish annual accounts and appoint a commissaire aux comptes.',
    },
    rail: 'held',
    receipting: {
      issuer: 'organization',
      instrument: 'reçu fiscal (Cerfa 11580)',
      note: 'A French association issues a reçu fiscal on the Cerfa form. The form is prescribed, so this is a template to implement rather than adapt.',
    },
    comms: {
      regime: 'eu_gdpr',
      law: 'GDPR with CNIL guidance',
      model: 'opt_in',
      impliedConsentMonths: null,
      inquiryConsentMonths: null,
      unsubscribeHonorDays: 10,
      requiresPhysicalAddress: true,
      note: 'Consent must be freely given, specific, informed and demonstrable, and the record of it has to be producible on request.',
    },
    grants: {
      wired: false,
      portals: ['Subventions via data.gouv.fr'],
      note: 'No French source is in the live registry yet.',
    },
    addressFormat: '{numero} {rue}, {code_postal} {ville}',
    timezone: 'Europe/Paris',
  }),

  jurisdiction('DE', {
    name: 'Germany',
    declaredTier: 'verified_workspace',
    language: 'de-DE',
    money: { currency: 'EUR', locale: 'de-DE' },
    identity: {
      label: 'Vereinsregisternummer',
      shortLabel: 'VR-Nr.',
      mask: 'VR XXXXX',
      pattern: '^VR\\d{3,6}$',
      helpText: 'The VR number from the Vereinsregister at your local Amtsgericht.',
      authority: 'Amtsgericht Vereinsregister',
    },
    registry: {
      name: 'DZI Spenden-Siegel list (no central machine-readable register)',
      kind: 'portal_scraper',
      url: 'https://www.dzi.de',
      wired: false,
    },
    filing: {
      name: 'Freistellungsbescheid renewal',
      authority: 'Finanzamt',
      note: 'Tax-privileged status is confirmed periodically by the tax office rather than through a public annual return.',
    },
    rail: 'held',
    receipting: {
      issuer: 'organization',
      instrument: 'Zuwendungsbestätigung',
      note: 'The prescribed donation confirmation follows an official template set by the Finanzministerium.',
    },
    comms: {
      regime: 'eu_gdpr',
      law: 'GDPR with UWG',
      model: 'opt_in',
      impliedConsentMonths: null,
      inquiryConsentMonths: null,
      unsubscribeHonorDays: 10,
      requiresPhysicalAddress: true,
      note: 'Germany enforces electronic marketing consent strictly, and the double opt-in record is the practical evidentiary standard.',
    },
    grants: {
      wired: false,
      portals: ['Förderdatenbank'],
      note: 'No German source is in the live registry yet.',
    },
    addressFormat: '{street} {number}, {plz} {city}',
    timezone: 'Europe/Berlin',
  }),

  jurisdiction('ZA', {
    name: 'South Africa',
    declaredTier: 'attested_workspace',
    language: 'en-ZA',
    money: { currency: 'ZAR', locale: 'en-ZA' },
    identity: {
      label: 'NPO Registration Number',
      shortLabel: 'NPO No.',
      mask: 'XXX-XXX NPO',
      pattern: '^\\d{3}\\d{3}NPO$',
      helpText: 'The number issued by the Department of Social Development, shown as 123-456 NPO.',
      authority: 'Department of Social Development',
    },
    registry: {
      name: 'DSD NPO register',
      kind: 'portal_scraper',
      url: 'https://www.npo.gov.za',
      wired: false,
    },
    filing: {
      name: 'Annual narrative and financial report',
      authority: 'Department of Social Development',
      note: 'Section 18A receipting status is granted separately by SARS.',
    },
    rail: 'held',
    receipting: {
      issuer: 'organization',
      instrument: 'Section 18A receipt',
      note: 'Only organizations with SARS Section 18A approval may issue a deductible-donation receipt.',
    },
    comms: {
      regime: 'unresearched',
      law: 'POPIA (not yet modelled)',
      model: 'opt_in',
      impliedConsentMonths: null,
      inquiryConsentMonths: null,
      unsubscribeHonorDays: 10,
      requiresPhysicalAddress: true,
      note: 'POPIA governs direct electronic marketing here and we have not modelled its rules. Sending is treated as consent-required until it is researched.',
    },
    grants: {
      wired: false,
      portals: ['National Lotteries Commission'],
      note: 'No South African source is in the live registry yet.',
    },
    addressFormat: '{street}, {suburb}, {city}, {province} {postal_code}',
    timezone: 'Africa/Johannesburg',
  }),

  jurisdiction('KE', {
    name: 'Kenya',
    declaredTier: 'attested_workspace',
    language: 'en-KE',
    money: { currency: 'KES', locale: 'en-KE' },
    identity: {
      label: 'NGO Registration Number',
      shortLabel: 'NGO No.',
      mask: null,
      pattern: '^[A-Z0-9./-]{6,32}$',
      helpText: 'The registration number issued by the NGO Coordination Board.',
      authority: 'NGO Coordination Board',
    },
    registry: {
      name: 'NGO Coordination Board register',
      kind: 'portal_scraper',
      url: 'https://ngobureau.go.ke',
      wired: false,
    },
    filing: {
      name: 'Annual report and audited accounts',
      authority: 'NGO Coordination Board',
      note: null,
    },
    rail: 'held',
    receipting: {
      issuer: 'none',
      instrument: null,
      note: 'No deductible-gift receipting mechanic is modelled for Kenya.',
    },
    comms: {
      regime: 'unresearched',
      law: 'Data Protection Act 2019 (not yet modelled)',
      model: 'opt_in',
      impliedConsentMonths: null,
      inquiryConsentMonths: null,
      unsubscribeHonorDays: 10,
      requiresPhysicalAddress: true,
      note: 'Kenya has a Data Protection Act with direct-marketing provisions we have not modelled. Sending is treated as consent-required.',
    },
    grants: {
      wired: false,
      portals: ['National Government Affirmative Action Fund'],
      note: 'No Kenyan source is in the live registry yet.',
    },
    addressFormat: '{street}, {city}, {county}',
    timezone: 'Africa/Nairobi',
  }),

  jurisdiction('NG', {
    name: 'Nigeria',
    declaredTier: 'attested_workspace',
    language: 'en-NG',
    money: { currency: 'NGN', locale: 'en-NG' },
    identity: {
      label: 'CAC Registration Number',
      shortLabel: 'RC No.',
      mask: 'RC XXXXXXX',
      pattern: '^(RC)?\\d{4,9}$',
      helpText:
        'The RC number issued by the Corporate Affairs Commission for incorporated trustees.',
      authority: 'Corporate Affairs Commission',
    },
    registry: {
      name: 'CAC public search',
      kind: 'portal_scraper',
      url: 'https://www.cac.gov.ng',
      wired: false,
    },
    filing: {
      name: 'Annual return',
      authority: 'Corporate Affairs Commission',
      note: null,
    },
    rail: 'held',
    receipting: {
      issuer: 'none',
      instrument: null,
      note: 'No deductible-gift receipting mechanic is modelled for Nigeria.',
    },
    comms: {
      regime: 'unresearched',
      law: 'Nigeria Data Protection Act (not yet modelled)',
      model: 'opt_in',
      impliedConsentMonths: null,
      inquiryConsentMonths: null,
      unsubscribeHonorDays: 10,
      requiresPhysicalAddress: true,
      note: 'The NDPA governs electronic marketing here and we have not modelled its rules. Sending is treated as consent-required.',
    },
    grants: {
      wired: false,
      portals: ['Open Treasury Nigeria'],
      note: 'No Nigerian source is in the live registry yet.',
    },
    addressFormat: '{street}, {lga}, {state}',
    timezone: 'Africa/Lagos',
  }),
];
