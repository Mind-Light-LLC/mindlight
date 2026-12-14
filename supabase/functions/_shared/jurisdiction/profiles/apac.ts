/**
 * Asia-Pacific jurisdiction profiles (Edge / Deno runtime).
 *
 * AUSTRALIA CARRIES A DIFFERENT CLOCK. The Spam Act requires an unsubscribe to
 * be honored within 5 business days, not the 10 that CAN-SPAM and CASL allow.
 * That single differing integer is the cheapest possible proof that the consent
 * engine is reading the profile rather than hardcoding a US assumption: the same
 * withdrawal produces a different deadline for an Australian workspace.
 *
 * Australia also gates deductibility on DGR endorsement, which is separate from
 * charity registration. An ACNC-registered charity is not automatically able to
 * issue a deductible-gift receipt, so `rail` stays `held` until the endorsement
 * check exists. India adds FCRA, which restricts foreign contributions
 * independently of domestic registration and is the reason its rail is held too.
 */

import { jurisdiction, type JurisdictionProfile } from '../jurisdictionTypes.ts';

export const APAC_JURISDICTIONS: readonly JurisdictionProfile[] = [
  jurisdiction('AU', {
    name: 'Australia',
    declaredTier: 'verified_giving',
    language: 'en-AU',
    money: { currency: 'AUD', locale: 'en-AU' },
    identity: {
      label: 'Australian Business Number (ABN)',
      shortLabel: 'ABN',
      mask: 'XX XXX XXX XXX',
      pattern: '^\\d{11}$',
      helpText: 'Eleven digits, shown on the ACNC register and on ABN Lookup.',
      authority: 'Australian Business Register and the ACNC',
    },
    registry: {
      name: 'ACNC register with ABN Lookup verification',
      kind: 'api',
      url: 'https://abr.business.gov.au',
      wired: false,
    },
    filing: {
      name: 'Annual Information Statement (AIS)',
      authority: 'Australian Charities and Not-for-profits Commission',
      note: 'Due within six months of the reporting period end. Financial reporting obligations scale with charity size.',
    },
    rail: 'held',
    receipting: {
      issuer: 'organization',
      instrument: 'receipt for a deductible gift',
      note: 'Only a charity endorsed as a Deductible Gift Recipient may issue a receipt for a tax-deductible gift. DGR endorsement is separate from ACNC registration, so charity status alone does not establish it.',
    },
    comms: {
      regime: 'au_spam_act',
      law: 'Spam Act 2003',
      model: 'opt_in',
      impliedConsentMonths: null,
      inquiryConsentMonths: null,
      unsubscribeHonorDays: 5,
      requiresPhysicalAddress: true,
      note: 'A commercial electronic message needs express or inferred consent, must identify the sender, and must carry a functional unsubscribe that is honored within 5 business days.',
    },
    grants: {
      wired: false,
      portals: ['GrantConnect'],
      note: 'No Australian source is in the live registry yet.',
    },
    addressFormat: '{street}, {suburb}, {state} {postcode}',
    timezone: 'Australia/Sydney',
  }),

  jurisdiction('IN', {
    name: 'India',
    declaredTier: 'verified_workspace',
    language: 'en-IN',
    money: { currency: 'INR', locale: 'en-IN' },
    identity: {
      label: 'NGO Darpan Unique ID',
      shortLabel: 'Darpan ID',
      mask: null,
      pattern: '^[A-Z0-9/]{8,24}$',
      helpText: 'The unique ID issued on the NITI Aayog NGO Darpan portal.',
      authority: 'NITI Aayog',
    },
    registry: {
      name: 'NGO Darpan portal',
      kind: 'portal_scraper',
      url: 'https://ngodarpan.gov.in',
      wired: false,
    },
    filing: {
      name: 'Form 10B and income tax return',
      authority: 'Income Tax Department',
      note: 'Sections 12A and 80G govern exemption and donor deduction respectively, and are renewed rather than granted once.',
    },
    rail: 'held',
    receipting: {
      issuer: 'organization',
      instrument: '80G receipt',
      note: 'Only an organization with a current 80G registration may issue a receipt supporting a donor deduction.',
    },
    comms: {
      regime: 'unresearched',
      law: 'DPDP Act 2023 (not yet modelled)',
      model: 'opt_in',
      impliedConsentMonths: null,
      inquiryConsentMonths: null,
      unsubscribeHonorDays: 10,
      requiresPhysicalAddress: true,
      note: 'The Digital Personal Data Protection Act governs consent here and we have not modelled its notice requirements. Sending is treated as consent-required.',
    },
    grants: {
      wired: false,
      portals: ['PFMS central sector schemes'],
      note: 'FCRA separately restricts foreign contributions, which is a compliance dimension no other jurisdiction in this registry has.',
    },
    addressFormat: '{street}, {locality}, {city}, {state} {pincode}',
    timezone: 'Asia/Kolkata',
  }),

  jurisdiction('JP', {
    name: 'Japan',
    declaredTier: 'verified_workspace',
    language: 'ja-JP',
    money: { currency: 'JPY', locale: 'ja-JP' },
    identity: {
      label: 'Corporate Number (法人番号)',
      shortLabel: 'Corporate No.',
      mask: 'XXXXXXXXXXXXX',
      pattern: '^\\d{13}$',
      helpText:
        'Thirteen digits assigned to every registered corporation, including NPO corporations.',
      authority: 'National Tax Agency',
    },
    registry: {
      name: 'Cabinet Office NPO portal',
      kind: 'api',
      url: 'https://www.npo-homepage.go.jp',
      wired: false,
    },
    filing: {
      name: 'Annual business report',
      authority: 'Prefectural government or the Cabinet Office',
      note: 'NPO corporations file business and financial reports with their supervising authority each year.',
    },
    rail: 'held',
    receipting: {
      issuer: 'organization',
      instrument: 'donation receipt',
      note: 'Donor deductibility depends on whether the organization holds certified (認定) status.',
    },
    comms: {
      regime: 'unresearched',
      law: 'Act on the Protection of Personal Information (not yet modelled)',
      model: 'opt_in',
      impliedConsentMonths: null,
      inquiryConsentMonths: null,
      unsubscribeHonorDays: 10,
      requiresPhysicalAddress: true,
      note: 'Japan requires opt-in for advertising email under the Act on Specified Commercial Transactions and we have not modelled the detail. Sending is treated as consent-required.',
    },
    grants: {
      wired: false,
      portals: ['Japan Fund for Global Environment'],
      note: 'No Japanese source is in the live registry yet.',
    },
    addressFormat: '{postal_code} {prefecture}{city}{street}',
    timezone: 'Asia/Tokyo',
  }),
];
