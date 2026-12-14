/**
 * US-CA jurisdiction pack (Edge / Deno runtime). Data, not prompt text.
 *
 * The first nested pack, overlaying US: Attorney General registration and the
 * annual RRF-1, the disclosure that must accompany a solicitation, raffle
 * registration with the Department of Justice, and the good-standing rule that
 * binds Mind Light itself as a charitable fundraising platform (AB 488).
 * Receipting is not_applicable with a citation: California conforms to the
 * federal deduction rules (Rev. and Tax. Code 17201), so the federal
 * acknowledgment rules govern and the state adds none.
 *
 * Every quotedText was fetched from leginfo on the retrieval date and hashed;
 * effective dates are the history line on each section. Nothing is recalled.
 */
import { definePack } from './packValidate.ts';
import type { Coverage, IsoDate, JurisdictionPack } from './packTypes.ts';
import { US_CA_LEGAL_FORMS, US_CA_TAX_STATUSES, addOneYear } from './entityAndTaxonomy.ts';

/**
 * The person who read every clause below against its source and confirmed it.
 * While this is null the pack is inert: every clause is a draft the evaluator
 * ignores and every dimension reads unresearched. Setting it is the review the
 * provenance rule requires, and it is one reviewable line in a commit.
 */
export type PackConfirmation = { readonly by: string; readonly on: IsoDate };
const CONFIRMATION = { by: 'Dishant Pujara', on: '2026-09-14' } as PackConfirmation | null;

const RETRIEVED: IsoDate = '2026-09-14';
const DRAFTED_BY =
  'claude-opus-5, session 2026-09-14; statute text fetched and quoted, not recalled';
const UNRESEARCHED: Coverage<unknown> = { status: 'unresearched' };

/** The pack as it reads under a given confirmation; tests build the published view here. */
export function usCaPack(
  CONFIRMATION: PackConfirmation | null,
  ENTITY_TAXONOMY_CONFIRMATION: PackConfirmation | null = null,
): JurisdictionPack {
  return definePack({
    code: 'US-CA',
    parent: 'US',
    name: 'California',
    version: '1.0.0',
    changelog: [
      {
        version: '1.0.0',
        date: RETRIEVED,
        clauseIds: [
          'solicitation.ag_registration',
          'solicitation.disclosure_at_solicitation',
          'solicitation.platform_good_standing',
          'filing.annual_report_rrf1',
          'fundraisingRestrictions.raffle_registration',
        ],
        reason: 'First authoring from fetched sources (T385).',
      },
    ],
    subdivisionPattern: null,
    dimensions: {
      solicitation: CONFIRMATION
        ? {
            status: 'covered',
            value: {
              registry: 'Attorney General, Registry of Charities and Fundraisers',
              initialForm: 'CT-1',
              annualForm: 'RRF-1',
            },
            authority: [
              {
                citation: 'Gov. Code 12585',
                requirement: 'See the clauses of this dimension.',
                url: null,
              },
              {
                citation: 'Gov. Code 12586',
                requirement: 'See the clauses of this dimension.',
                url: null,
              },
              {
                citation: 'Bus. and Prof. Code 17510.3',
                requirement: 'See the clauses of this dimension.',
                url: null,
              },
              {
                citation: 'Gov. Code 12599.9',
                requirement: 'See the clauses of this dimension.',
                url: null,
              },
            ],
            verifiedAt: CONFIRMATION.on,
            verifiedBy: CONFIRMATION.by,
            reviewBy: '2027-01-31',
          }
        : UNRESEARCHED,
      filing: CONFIRMATION
        ? {
            status: 'covered',
            value: { instrument: 'RRF-1', dueMonthsAfterPeriodEnd: 4, dueDay: 15 },
            authority: [
              {
                citation: 'Gov. Code 12586(d)',
                requirement: 'See the clauses of this dimension.',
                url: null,
              },
            ],
            verifiedAt: CONFIRMATION.on,
            verifiedBy: CONFIRMATION.by,
            reviewBy: '2027-01-31',
          }
        : UNRESEARCHED,
      fundraisingRestrictions: CONFIRMATION
        ? {
            status: 'covered',
            value: { raffleRegistry: 'Department of Justice' },
            authority: [
              {
                citation: 'Penal Code 320.5(h)(1)',
                requirement: 'See the clauses of this dimension.',
                url: null,
              },
            ],
            verifiedAt: CONFIRMATION.on,
            verifiedBy: CONFIRMATION.by,
            reviewBy: '2027-01-31',
          }
        : UNRESEARCHED,
      receipting: CONFIRMATION
        ? {
            status: 'not_applicable',
            // California conforms to the federal itemized deduction rules, so the federal acknowledgment rules govern and the state adds no separate receipt content rule.
            authority: [
              {
                citation: 'Rev. and Tax. Code 17201(a)',
                requirement: 'See the clauses of this dimension.',
                url: null,
              },
            ],
            verifiedAt: CONFIRMATION.on,
            verifiedBy: CONFIRMATION.by,
          }
        : UNRESEARCHED,
      identity: ENTITY_TAXONOMY_CONFIRMATION
        ? {
            status: 'covered',
            value: {
              registry: 'CA Registry of Charities and Fundraisers',
              identifier: 'CT-1 / RCT Registration Number',
            },
            authority: [
              {
                citation: 'Gov. Code 12585',
                requirement:
                  'Charitable entities holding property in California register with the CA Registry of Charities and Fundraisers.',
                url: null,
              },
            ],
            verifiedAt: ENTITY_TAXONOMY_CONFIRMATION.on,
            verifiedBy: ENTITY_TAXONOMY_CONFIRMATION.by,
            reviewBy: addOneYear(ENTITY_TAXONOMY_CONFIRMATION.on),
          }
        : UNRESEARCHED,
      entityTypes: ENTITY_TAXONOMY_CONFIRMATION
        ? {
            status: 'covered',
            value: { legalForms: US_CA_LEGAL_FORMS, taxStatuses: US_CA_TAX_STATUSES },
            authority: [
              {
                citation: 'Corp. Code 5110/7110/9110/18035; Civ. Code 4000; Gov. Code 12585',
                requirement:
                  'California organizational legal forms (P1454) are distinct from tax statuses.',
                url: null,
              },
              {
                citation: 'Rev. and Tax. Code 23701d',
                requirement: 'California Franchise Tax Board 23701d charitable tax exemption.',
                url: null,
              },
            ],
            verifiedAt: ENTITY_TAXONOMY_CONFIRMATION.on,
            verifiedBy: ENTITY_TAXONOMY_CONFIRMATION.by,
            reviewBy: addOneYear(ENTITY_TAXONOMY_CONFIRMATION.on),
          }
        : UNRESEARCHED,
      comms: UNRESEARCHED,
      money: UNRESEARCHED,
      taxonomy: ENTITY_TAXONOMY_CONFIRMATION
        ? {
            status: 'not_applicable',
            authority: [
              {
                citation: 'Gov. Code 12585; IRS NTEE (P6733) / ICNPO (Q124022726)',
                requirement:
                  'California conforms to US IRS NTEE classification (mapped to ICNPO Q124022726) without a separate state taxonomy.',
                url: null,
              },
            ],
            verifiedAt: ENTITY_TAXONOMY_CONFIRMATION.on,
            verifiedBy: ENTITY_TAXONOMY_CONFIRMATION.by,
          }
        : UNRESEARCHED,
      connectors: UNRESEARCHED,
      residency: UNRESEARCHED,
    },
    clauses: [
      {
        clauseId: 'solicitation.ag_registration',
        version: 1,
        status: CONFIRMATION ? 'published' : 'draft',
        dimension: 'solicitation',
        verb: 'send_solicitation',
        when: { kind: 'always' },
        effect: 'require',
        requires: [
          {
            kind: 'registration_on_file',
            authority: 'California Attorney General, Registry of Charities and Fundraisers',
          },
        ],
        authority: {
          citation: 'Gov. Code 12585(a) and 12586(a)',
          requirement:
            'A charitable corporation, unincorporated association, or trustee holding property for charitable purposes in California must file an initial registration with the Attorney General within 30 days of first receiving property and then file periodic reports under oath.',
          url: 'https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=GOV&sectionNum=12585.',
        },
        // History line on the section: "(Amended by Stats. 2006, Ch. 567, Sec. 18. Effective January 1, 2007.)" The duty predates this; the current wording is in force from that date.
        effectiveFrom: '2007-01-01',
        effectiveTo: null,
        verifiedAt: CONFIRMATION?.on ?? '',
        verifiedBy: CONFIRMATION?.by ?? '',
        draftedBy: DRAFTED_BY,
        source: {
          url: 'https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=GOV&sectionNum=12585.',
          contentHash: '135e5649ca85a8bd3f7a03dde51ab99362da58bf6c78d4fc7c719cc2adcaa1a4',
          retrievedAt: RETRIEVED,
          quotedText:
            'Every charitable corporation, unincorporated association, and trustee subject to this article shall file with the Attorney General an initial registration form, under oath, setting forth information and attaching documents prescribed in accordance with rules and regulations of the Attorney General, within 30 days after the corporation, unincorporated association, or trustee initially receives property.',
        },
        reviewBy: CONFIRMATION ? '2027-01-31' : '',
        supersedes: null,
        changeReason: null,
        changeKind: null,
      },
      {
        clauseId: 'solicitation.disclosure_at_solicitation',
        version: 1,
        status: CONFIRMATION ? 'published' : 'draft',
        dimension: 'solicitation',
        verb: 'send_solicitation',
        when: { kind: 'always' },
        effect: 'require',
        requires: [
          { kind: 'content_field', field: 'organizationNameAndAddress' },
          { kind: 'content_field', field: 'deductibilityStatement' },
        ],
        authority: {
          citation: 'Bus. and Prof. Code 17510.3(a)',
          requirement:
            'Before any solicitation for charitable purposes the solicitor must present, on a card or in the printed material, the name and address of the organization and the percentage of the gift that is deductible, or the statement that the contribution is not tax deductible.',
          url: 'https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=BPC&sectionNum=17510.3.',
        },
        // History line on the section: "(Amended by Stats. 2005, Ch. 212, Sec. 1. Effective January 1, 2006.)"
        effectiveFrom: '2006-01-01',
        effectiveTo: null,
        verifiedAt: CONFIRMATION?.on ?? '',
        verifiedBy: CONFIRMATION?.by ?? '',
        draftedBy: DRAFTED_BY,
        source: {
          url: 'https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=BPC&sectionNum=17510.3.',
          contentHash: '41d8368aa5dbb289a5b4c439bc2c06b080611fe413df66285449196fd59b74a6',
          retrievedAt: RETRIEVED,
          quotedText:
            'Prior to any solicitation or sales solicitation for charitable purposes, the solicitor or seller shall exhibit to the prospective donor or purchaser a card entitled "Solicitation or Sale for Charitable Purposes Card." [...] Information on the card or printed material shall be presented in at least 10-point type and shall include the following: (1) The name and address of the combined campaign, each organization, or fund on behalf of which all or any part of the money collected will be utilized for charitable purposes. [...] (4) The percentage of the total gift or purchase price which may be deducted as a charitable contribution under both federal and state law. If no portion is so deductible the card shall state that "This contribution is not tax deductible."',
        },
        reviewBy: CONFIRMATION ? '2027-01-31' : '',
        supersedes: null,
        changeReason: null,
        changeKind: null,
      },
      {
        clauseId: 'solicitation.platform_good_standing',
        version: 1,
        status: CONFIRMATION ? 'published' : 'draft',
        dimension: 'solicitation',
        verb: 'publish_public_field',
        when: { kind: 'always' },
        effect: 'require',
        requires: [{ kind: 'content_field', field: 'goodStandingEvidence' }],
        authority: {
          citation: 'Gov. Code 12599.9(d)(2)',
          requirement:
            'A charitable fundraising platform may only solicit for, or receive and distribute donations to, charitable organizations in good standing, which it may determine from the lists published by the IRS, the Franchise Tax Board, and the Attorney General. This binds Mind Light as the platform, so publishing a California organization with a giving path requires a good-standing check on record.',
          url: 'https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=GOV&sectionNum=12599.9.',
        },
        // History line on the section: "(Amended by Stats. 2024, Ch. 80, Sec. 61. (SB 1525) Effective January 1, 2025.)" The original AB 488 operative date is not in the fetched source, so the window starts at the current text.
        effectiveFrom: '2025-01-01',
        effectiveTo: null,
        verifiedAt: CONFIRMATION?.on ?? '',
        verifiedBy: CONFIRMATION?.by ?? '',
        draftedBy: DRAFTED_BY,
        source: {
          url: 'https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=GOV&sectionNum=12599.9.',
          contentHash: '06bf31a66d25471be918217aea91dff8c5fb0882c3cb0f762280628a54066f09',
          retrievedAt: RETRIEVED,
          quotedText:
            'A charitable fundraising platform or platform charity shall only solicit, permit, or otherwise enable solicitations, or receive, control, or distribute funds from donations for recipient charitable organizations or other charitable organizations in good standing. To determine good standing of recipient charitable organizations or other charitable organizations, a charitable fundraising platform or platform charity may rely on electronic lists periodically published by the Internal Revenue Service, the Franchise Tax Board, and the Attorney General.',
        },
        reviewBy: CONFIRMATION ? '2027-01-31' : '',
        supersedes: null,
        changeReason: null,
        changeKind: null,
      },
      {
        clauseId: 'filing.annual_report_rrf1',
        version: 1,
        status: CONFIRMATION ? 'published' : 'draft',
        dimension: 'filing',
        verb: 'file_annual_return',
        when: { kind: 'always' },
        effect: 'require',
        requires: [],
        authority: {
          citation: 'Gov. Code 12586(d)',
          requirement:
            'The periodic written report to the Attorney General (the RRF-1) is due not later than four months and 15 days after the close of the fiscal year.',
          url: 'https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=GOV&sectionNum=12586.',
        },
        // History line on the section: "(Amended by Stats. 2021, Ch. 50, Sec. 109. (AB 378) Effective January 1, 2022.)"
        effectiveFrom: '2022-01-01',
        effectiveTo: null,
        verifiedAt: CONFIRMATION?.on ?? '',
        verifiedBy: CONFIRMATION?.by ?? '',
        draftedBy: DRAFTED_BY,
        source: {
          url: 'https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=GOV&sectionNum=12586.',
          contentHash: '76c88f712adfde150ee9f4a417bbbef2e381d2106f391d04e770da711fe7c9b1',
          retrievedAt: RETRIEVED,
          quotedText:
            'The first periodic written report, unless the filing thereof is suspended as herein provided, shall be filed not later than four months and 15 days following the close of the first calendar or fiscal year in which property is initially received.',
        },
        reviewBy: CONFIRMATION ? '2027-01-31' : '',
        supersedes: null,
        changeReason: null,
        changeKind: null,
      },
      {
        clauseId: 'fundraisingRestrictions.raffle_registration',
        version: 1,
        status: CONFIRMATION ? 'published' : 'draft',
        dimension: 'fundraisingRestrictions',
        verb: 'run_raffle',
        when: { kind: 'always' },
        effect: 'require',
        requires: [
          {
            kind: 'registration_on_file',
            authority: 'California Department of Justice, raffle registration',
          },
        ],
        authority: {
          citation: 'Penal Code 320.5(h)(1)',
          requirement:
            'An eligible organization may not conduct a raffle unless it registers annually with the Department of Justice.',
          url: 'https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=PEN&sectionNum=320.5.',
        },
        // History line on the section: "(Amended by Stats. 2009, Ch. 38, Sec. 1. (SB 200) Effective January 1, 2010.)"
        effectiveFrom: '2010-01-01',
        effectiveTo: null,
        verifiedAt: CONFIRMATION?.on ?? '',
        verifiedBy: CONFIRMATION?.by ?? '',
        draftedBy: DRAFTED_BY,
        source: {
          url: 'https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=PEN&sectionNum=320.5.',
          contentHash: 'e146ce3cebf3d4a6ac18573b07d0358bd6b26fddd20fa140146b9808d81c1837',
          retrievedAt: RETRIEVED,
          quotedText:
            'An eligible organization may not conduct a raffle authorized under this section, unless it registers annually with the Department of Justice.',
        },
        reviewBy: CONFIRMATION ? '2027-01-31' : '',
        supersedes: null,
        changeReason: null,
        changeKind: null,
      },
    ],
    disabledVerbs: [],
  });
}

export const US_CA: JurisdictionPack = usCaPack(CONFIRMATION);
