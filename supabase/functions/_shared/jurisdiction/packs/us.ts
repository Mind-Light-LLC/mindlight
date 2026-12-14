/**
 * US-FED jurisdiction pack (Edge / Deno runtime). Data, not prompt text.
 *
 * What a United States nonprofit must do before the governed verbs may run,
 * at the federal level: the written acknowledgment and quid pro quo rules on a
 * receipt, the annual return, the public inspection duty, and the
 * nondeductibility disclosure on a solicitation. The filing thresholds and due
 * date are the dated series in `packages/compliance/src/filingRules.ts`, so the
 * compliance engine and this pack read one set of numbers.
 *
 * Every quotedText was fetched from the cited page on the retrieval date and
 * hashed; the effective dates come from the statute's own notes, cited inline.
 * Nothing here is recalled from memory. Dimensions not listed as covered are
 * unresearched on purpose: comms is enforced by the consent engine off the
 * country profile, and raffles are state law this pack has not looked at.
 */
import { definePack } from './packValidate.ts';
import type { Coverage, IsoDate, JurisdictionPack } from './packTypes.ts';
import {
  US_IDENTITY_SPEC,
  US_NTEE_TO_ICNPO,
  US_TAX_STATUSES,
  addOneYear,
} from './entityAndTaxonomy.ts';
import { US_FILING_RULES } from '../../../../../packages/compliance/src/filingRules.ts';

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

const coveredDimension = <T>(
  conf: PackConfirmation,
  value: T,
  citation: string,
  requirement: string,
): Coverage<T> => ({
  status: 'covered',
  value,
  authority: [{ citation, requirement, url: null }],
  verifiedAt: conf.on,
  verifiedBy: conf.by,
  reviewBy: addOneYear(conf.on),
});

/** The pack as it reads under a given confirmation; tests build the published view here. */
export function usPack(
  CONFIRMATION: PackConfirmation | null,
  ENTITY_TAXONOMY_CONFIRMATION: PackConfirmation | null = null,
): JurisdictionPack {
  return definePack({
    code: 'US',
    parent: null,
    name: 'United States (federal)',
    version: '1.0.1',
    changelog: [
      {
        version: '1.0.1',
        date: '2026-09-15',
        clauseIds: ['receipting.quid_pro_quo_disclosure', 'filing.annual_return'],
        reason:
          'Two requirement sentences carried authoring notes (the 75.01 threshold encoding, the US_FILING_RULES pointer) that printed on the compliance tab once the packs reached the browser (T388). The notes moved to comments; no rule, threshold, or source changed, so the clause versions stand (T397).',
      },
      {
        version: '1.0.0',
        date: RETRIEVED,
        clauseIds: [
          'receipting.written_acknowledgment',
          'receipting.quid_pro_quo_disclosure',
          'filing.annual_return',
          'filing.public_inspection',
          'solicitation.nondeductible_disclosure',
        ],
        reason: 'First authoring from fetched sources (T385).',
      },
    ],
    subdivisionPattern: '^[A-Z]{2}$',
    dimensions: {
      receipting: CONFIRMATION
        ? {
            status: 'covered',
            value: { issuer: 'organization', instrument: 'written acknowledgment' },
            authority: [
              {
                citation: 'IRC 170(f)(8)',
                requirement: 'See the clauses of this dimension.',
                url: null,
              },
              {
                citation: 'IRC 6115',
                requirement: 'See the clauses of this dimension.',
                url: null,
              },
            ],
            verifiedAt: CONFIRMATION.on,
            verifiedBy: CONFIRMATION.by,
            reviewBy: '2027-09-14',
          }
        : UNRESEARCHED,
      filing: CONFIRMATION
        ? {
            status: 'covered',
            value: US_FILING_RULES,
            authority: [
              {
                citation: 'IRC 6033(a)(1)',
                requirement: 'See the clauses of this dimension.',
                url: null,
              },
              {
                citation: 'IRC 6104(d)',
                requirement: 'See the clauses of this dimension.',
                url: null,
              },
            ],
            verifiedAt: CONFIRMATION.on,
            verifiedBy: CONFIRMATION.by,
            reviewBy: '2027-09-14',
          }
        : UNRESEARCHED,
      solicitation: CONFIRMATION
        ? {
            status: 'covered',
            value: { federalRegistration: null, disclosures: ['IRC 6113'] },
            authority: [
              {
                citation: 'IRC 6113',
                requirement: 'See the clauses of this dimension.',
                url: null,
              },
            ],
            verifiedAt: CONFIRMATION.on,
            verifiedBy: CONFIRMATION.by,
            reviewBy: '2027-09-14',
          }
        : UNRESEARCHED,
      identity: ENTITY_TAXONOMY_CONFIRMATION
        ? coveredDimension(
            ENTITY_TAXONOMY_CONFIRMATION,
            US_IDENTITY_SPEC,
            'IRC 6109',
            'Taxpayer identification number (IRS EIN, Wikidata P1297).',
          )
        : UNRESEARCHED,
      entityTypes: ENTITY_TAXONOMY_CONFIRMATION
        ? coveredDimension(
            ENTITY_TAXONOMY_CONFIRMATION,
            US_TAX_STATUSES,
            'IRC 501(c)',
            'Federal tax-exempt statuses (P13210: 501c3, 501c4, 501c5, 501c6, 501c7, 501c19).',
          )
        : UNRESEARCHED,
      comms: UNRESEARCHED,
      fundraisingRestrictions: UNRESEARCHED,
      money: UNRESEARCHED,
      taxonomy: ENTITY_TAXONOMY_CONFIRMATION
        ? coveredDimension(
            ENTITY_TAXONOMY_CONFIRMATION,
            US_NTEE_TO_ICNPO,
            'IRS NTEE (P6733) and ICNPO (Q124022726)',
            'NTEE major categories A through Z mapped to the 12 canonical ICNPO groups.',
          )
        : UNRESEARCHED,
      connectors: UNRESEARCHED,
      residency: UNRESEARCHED,
    },
    clauses: [
      {
        clauseId: 'receipting.written_acknowledgment',
        version: 1,
        status: CONFIRMATION ? 'published' : 'draft',
        dimension: 'receipting',
        verb: 'issue_donation_acknowledgment',
        when: {
          kind: 'amount_at_least',
          field: 'amount',
          threshold: [
            {
              value: 250,
              effectiveFrom: '1994-01-01',
              effectiveTo: null,
              authority: {
                citation: 'IRC 170(f)(8)(A)',
                requirement: 'See the clause authority.',
                url: null,
              },
            },
          ],
        },
        effect: 'require',
        requires: [
          { kind: 'content_field', field: 'contributionDescription' },
          { kind: 'content_field', field: 'goodsOrServicesStatement' },
        ],
        authority: {
          citation: 'IRC 170(f)(8)(A) and (B)',
          requirement:
            'For a donor to deduct a contribution of $250 or more, the organization must give a contemporaneous written acknowledgment stating the amount of cash and a description of any property contributed, whether the organization provided any goods or services in return, and a description and good-faith estimate of the value of any it did.',
          url: 'https://www.law.cornell.edu/uscode/text/26/170',
        },
        // Pub. L. 103-66, title XIII, section 13172(b): "The provisions of this section [amending this section] shall apply to contributions made on or after January 1, 1994."
        effectiveFrom: '1994-01-01',
        effectiveTo: null,
        verifiedAt: CONFIRMATION?.on ?? '',
        verifiedBy: CONFIRMATION?.by ?? '',
        draftedBy: DRAFTED_BY,
        source: {
          url: 'https://www.law.cornell.edu/uscode/text/26/170',
          contentHash: '9f9acd3c221736386409d1e64e79f5291a68c3de7931dc8a750331a36bb00a04',
          retrievedAt: RETRIEVED,
          quotedText:
            'No deduction shall be allowed under subsection (a) for any contribution of $250 or more unless the taxpayer substantiates the contribution by a contemporaneous written acknowledgment of the contribution by the donee organization that meets the requirements of subparagraph (B). (B) Content of acknowledgement An acknowledgement meets the requirements of this subparagraph if it includes the following information: (i) The amount of cash and a description (but not value) of any property other than cash contributed. (ii) Whether the donee organization provided any goods or services in consideration, in whole or in part, for any property described in clause (i). (iii) A description and good faith estimate of the value of any goods or services referred to in clause (ii) or, if such goods or services consist solely of intangible religious benefits, a statement to that effect.',
        },
        reviewBy: CONFIRMATION ? '2027-09-14' : '',
        supersedes: null,
        changeReason: null,
        changeKind: null,
      },
      {
        clauseId: 'receipting.quid_pro_quo_disclosure',
        version: 1,
        status: CONFIRMATION ? 'published' : 'draft',
        dimension: 'receipting',
        verb: 'issue_donation_acknowledgment',
        when: {
          kind: 'amount_at_least',
          field: 'amount',
          threshold: [
            {
              // The statute says "in excess of $75", so $75.00 itself is not covered.
              value: 75.01,
              effectiveFrom: '1994-01-01',
              effectiveTo: null,
              authority: {
                citation: 'IRC 6115(a)',
                requirement: 'See the clause authority.',
                url: null,
              },
            },
          ],
        },
        effect: 'require',
        requires: [{ kind: 'content_field', field: 'goodsOrServicesStatement' }],
        authority: {
          citation: 'IRC 6115(a)',
          requirement:
            'For a payment in excess of $75 made partly as a contribution and partly for goods or services, the organization must provide, with the solicitation or the receipt, a written statement that the deductible amount is limited to the excess over the value of the goods or services, with a good-faith estimate of that value.',
          url: 'https://www.law.cornell.edu/uscode/text/26/6115',
        },
        // Pub. L. 103-66, title XIII, section 13173(d): "shall apply to quid pro quo contributions made on or after January 1, 1994."
        effectiveFrom: '1994-01-01',
        effectiveTo: null,
        verifiedAt: CONFIRMATION?.on ?? '',
        verifiedBy: CONFIRMATION?.by ?? '',
        draftedBy: DRAFTED_BY,
        source: {
          url: 'https://www.law.cornell.edu/uscode/text/26/6115',
          contentHash: '9b13ab1b6eb66e5ce60fd5ee33602a0a965d92dd4016aa88bdb1d504ae118f05',
          retrievedAt: RETRIEVED,
          quotedText:
            'If an organization described in section 170(c) (other than paragraph (1) thereof) receives a quid pro quo contribution in excess of $75, the organization shall, in connection with the solicitation or receipt of the contribution, provide a written statement which (1) informs the donor that the amount of the contribution that is deductible for Federal income tax purposes is limited to the excess of the amount of any money and the value of any property other than money contributed by the donor over the value of the goods or services provided by the organization, and (2) provides the donor with a good faith estimate of the value of such goods or services.',
        },
        reviewBy: CONFIRMATION ? '2027-09-14' : '',
        supersedes: null,
        changeReason: null,
        changeKind: null,
      },
      {
        clauseId: 'filing.annual_return',
        version: 1,
        status: CONFIRMATION ? 'published' : 'draft',
        dimension: 'filing',
        verb: 'file_annual_return',
        when: { kind: 'always' },
        effect: 'require',
        requires: [],
        // Which form, the thresholds, and the due date are the dated filing coverage
        // value above (US_FILING_RULES), not part of this sentence.
        authority: {
          citation: 'IRC 6033(a)(1)',
          requirement:
            'Every organization exempt under section 501(a) must file an annual return of its gross income, receipts, and disbursements; which form, the thresholds, and the due date depend on its size and its fiscal year.',
          url: 'https://www.law.cornell.edu/uscode/text/26/6033',
        },
        // Source credit on the section: "Aug. 16, 1954, ch. 736, 68A Stat. 58", the enactment of the 1954 Code. Later amendments changed the wording, not the duty.
        effectiveFrom: '1954-08-16',
        effectiveTo: null,
        verifiedAt: CONFIRMATION?.on ?? '',
        verifiedBy: CONFIRMATION?.by ?? '',
        draftedBy: DRAFTED_BY,
        source: {
          url: 'https://www.law.cornell.edu/uscode/text/26/6033',
          contentHash: 'ef33a51deab58cd162a2437095d1141ec8190d0fe15503866d9d6247677c0ffe',
          retrievedAt: RETRIEVED,
          quotedText:
            'Except as provided in paragraph (3), every organization exempt from taxation under section 501(a) shall file an annual return, stating specifically the items of gross income, receipts, and disbursements, and such other information for the purpose of carrying out the internal revenue laws as the Secretary may by forms or regulations prescribe',
        },
        reviewBy: CONFIRMATION ? '2027-09-14' : '',
        supersedes: null,
        changeReason: null,
        changeKind: null,
      },
      {
        clauseId: 'filing.public_inspection',
        version: 1,
        status: CONFIRMATION ? 'published' : 'draft',
        dimension: 'filing',
        verb: 'publish_public_field',
        when: { kind: 'always' },
        effect: 'permit',
        requires: [],
        authority: {
          citation: 'IRC 6104(d)(1)',
          requirement:
            'An exempt organization must make its annual returns and exemption application available for public inspection and provide copies on request, so publishing them is permitted; the duty exists whether or not the organization publishes.',
          url: 'https://www.law.cornell.edu/uscode/text/26/6104',
        },
        // The statute (Pub. L. 105-277 section 1004(b)(3)) applies to requests made after the later of December 31, 1998 or the 60th day after regulations issued; the regulation, 26 CFR 301.6104(d)-1(h), is applicable June 8, 1999 for organizations other than private foundations.
        effectiveFrom: '1999-06-08',
        effectiveTo: null,
        verifiedAt: CONFIRMATION?.on ?? '',
        verifiedBy: CONFIRMATION?.by ?? '',
        draftedBy: DRAFTED_BY,
        source: {
          url: 'https://www.law.cornell.edu/cfr/text/26/301.6104(d)-1',
          contentHash: '9dc3df60fa9792c99cdff7e4bd234559bb7e249158574edbcfd7b4f1a5868a11',
          retrievedAt: RETRIEVED,
          quotedText:
            '(h) Effective date (1) In general. For a tax-exempt organization, other than a private foundation, this section is applicable June 8, 1999.',
        },
        reviewBy: CONFIRMATION ? '2027-09-14' : '',
        supersedes: null,
        changeReason: null,
        changeKind: null,
      },
      {
        clauseId: 'solicitation.nondeductible_disclosure',
        version: 1,
        status: CONFIRMATION ? 'published' : 'draft',
        dimension: 'solicitation',
        verb: 'send_solicitation',
        when: { kind: 'entity_type_in', types: ['501c4', '501c6'] },
        effect: 'require',
        requires: [{ kind: 'content_field', field: 'nondeductibilityStatement' }],
        authority: {
          citation: 'IRC 6113(a)',
          requirement:
            'A fundraising solicitation by an organization that cannot receive deductible contributions must state conspicuously that gifts to it are not deductible as charitable contributions. The statute exempts organizations whose gross receipts are normally $100,000 or less; this clause does not model that exemption and so over-requires for them.',
          url: 'https://www.law.cornell.edu/uscode/text/26/6113',
        },
        // Pub. L. 100-203, title X, section 10701(d): "shall apply to solicitations after January 31, 1988."
        effectiveFrom: '1988-02-01',
        effectiveTo: null,
        verifiedAt: CONFIRMATION?.on ?? '',
        verifiedBy: CONFIRMATION?.by ?? '',
        draftedBy: DRAFTED_BY,
        source: {
          url: 'https://www.law.cornell.edu/uscode/text/26/6113',
          contentHash: 'abcfc8bdd8b7cdf911925e7ca8263bfd1c221cfafc1bb9cc99bfeab28345edd9',
          retrievedAt: RETRIEVED,
          quotedText:
            'Each fundraising solicitation by (or on behalf of) an organization to which this section applies shall contain an express statement (in a conspicuous and easily recognizable format) that contributions or gifts to such organization are not deductible as charitable contributions for Federal income tax purposes.',
        },
        reviewBy: CONFIRMATION ? '2027-09-14' : '',
        supersedes: null,
        changeReason: null,
        changeKind: null,
      },
    ],
    disabledVerbs: [],
  });
}

export const US: JurisdictionPack = usPack(CONFIRMATION);
