/**
 * US-FL jurisdiction pack (Edge / Deno runtime). Data, not prompt text.
 *
 * The second nested pack, and the proof the abstraction is real: the same
 * verbs a California organization runs answer differently here. Florida
 * requires registration with the Department of Agriculture and Consumer
 * Services before soliciting (s. 496.405), disclosures at the point of
 * solicitation (s. 496.411(2)), and, unlike California, a state rule on the
 * receipt itself: the statutory registration statement and the registration
 * number on every confirmation, receipt, or reminder (s. 496.411(3) and (6)).
 *
 * Every quotedText was fetched from flsenate.gov (2025 statutes) on the
 * retrieval date and hashed; effective dates come from the session laws named
 * in each section's History line, fetched from laws.flrules.org. Nothing is
 * recalled. Filing (s. 496.407) and raffles are unresearched here on purpose.
 */
import { definePack } from './packValidate.ts';
import type { Coverage, IsoDate, JurisdictionPack } from './packTypes.ts';

/**
 * The person who read every clause below against its source and confirmed it.
 * While this is null the pack is inert: every clause is a draft the evaluator
 * ignores and every dimension reads unresearched. Setting it is the review the
 * provenance rule requires, and it is one reviewable line in a commit.
 */
export type PackConfirmation = { readonly by: string; readonly on: IsoDate };
const CONFIRMATION = { by: 'Dishant Pujara', on: '2026-09-14' } as PackConfirmation | null;

const RETRIEVED: IsoDate = '2026-09-14';
/** Florida acts take effect July 1; each clause is re-read after the next session's effective date. */
const REVIEW_BY: IsoDate = '2027-07-01';
const DRAFTED_BY =
  'claude-opus-5, session 2026-09-14; statute text fetched and quoted, not recalled';
const UNRESEARCHED: Coverage<unknown> = { status: 'unresearched' };

/** The pack as it reads under a given confirmation; tests build the published view here. */
export function usFlPack(CONFIRMATION: PackConfirmation | null): JurisdictionPack {
  return definePack({
    code: 'US-FL',
    parent: 'US',
    name: 'Florida',
    version: '1.0.2',
    changelog: [
      {
        version: '1.0.2',
        date: '2026-09-15',
        clauseIds: [],
        reason:
          'Every reviewBy moved from 2026-08-01, a date already past on the day the pack was verified (so every Florida citation read review overdue from day one), to 2027-07-01, the next date Florida acts take effect. No clause text changed (T395).',
      },
      {
        version: '1.0.1',
        date: '2026-09-14',
        clauseIds: [],
        reason:
          'Solicitation coverage value gains the division contact (toll-free number, website) from https://www.fdacs.gov/Contact-Us so the s. 496.411(3) statement can carry it (T387-b). No clause changed.',
      },
      {
        version: '1.0.0',
        date: RETRIEVED,
        clauseIds: [
          'solicitation.fdacs_registration',
          'solicitation.point_of_solicitation_disclosures',
          'solicitation.registration_statement',
          'receipting.registration_statement',
          'receipting.registration_number',
          'solicitation.web_registration_statement',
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
              registry:
                'Florida Department of Agriculture and Consumer Services, Division of Consumer Services',
              instrument: 'registration statement (s. 496.405), renewed annually',
              pointOfSolicitationDisclosures: 's. 496.411(2)',
              // s. 496.411(3) requires the statement to carry the division's toll-free
              // number and website. Read from https://www.fdacs.gov/Contact-Us on
              // 2026-09-14: "Consumer Assistance and Information: 1-800-HELP-FLA
              // (1-800-435-7352)". Not typed from memory.
              division: {
                tollFree: '1-800-HELP-FLA (1-800-435-7352)',
                website: 'www.FDACS.gov',
                sourceUrl: 'https://www.fdacs.gov/Contact-Us',
                retrievedAt: '2026-09-14',
              },
            },
            authority: [
              {
                citation: 's. 496.405(1), F.S.',
                requirement: 'See the clauses of this dimension.',
                url: null,
              },
              {
                citation: 's. 496.411(2), F.S.',
                requirement: 'See the clauses of this dimension.',
                url: null,
              },
              {
                citation: 's. 496.411(3), F.S.',
                requirement: 'See the clauses of this dimension.',
                url: null,
              },
            ],
            verifiedAt: CONFIRMATION.on,
            verifiedBy: CONFIRMATION.by,
            reviewBy: REVIEW_BY,
          }
        : UNRESEARCHED,
      receipting: CONFIRMATION
        ? {
            status: 'covered',
            value: {
              addsToFederal:
                'the s. 496.411(3) statement and the s. 496.411(6) registration number on every confirmation, receipt, or reminder',
            },
            authority: [
              {
                citation: 's. 496.411(3), F.S.',
                requirement: 'See the clauses of this dimension.',
                url: null,
              },
              {
                citation: 's. 496.411(6), F.S.',
                requirement: 'See the clauses of this dimension.',
                url: null,
              },
            ],
            verifiedAt: CONFIRMATION.on,
            verifiedBy: CONFIRMATION.by,
            reviewBy: REVIEW_BY,
          }
        : UNRESEARCHED,
      identity: UNRESEARCHED,
      entityTypes: UNRESEARCHED,
      filing: UNRESEARCHED,
      comms: UNRESEARCHED,
      fundraisingRestrictions: UNRESEARCHED,
      money: UNRESEARCHED,
      taxonomy: UNRESEARCHED,
      connectors: UNRESEARCHED,
      residency: UNRESEARCHED,
    },
    clauses: [
      {
        clauseId: 'solicitation.fdacs_registration',
        version: 1,
        status: CONFIRMATION ? 'published' : 'draft',
        dimension: 'solicitation',
        verb: 'send_solicitation',
        when: { kind: 'always' },
        effect: 'require',
        requires: [
          {
            kind: 'registration_on_file',
            authority:
              'Florida Department of Agriculture and Consumer Services, Division of Consumer Services',
          },
        ],
        authority: {
          citation: 's. 496.405(1), F.S.',
          requirement:
            'A charitable organization that intends to solicit contributions in or from Florida by any means must file an initial registration statement with the department before soliciting, and a renewal statement annually thereafter.',
          url: 'https://www.flsenate.gov/Laws/Statutes/2025/496.405',
        },
        // History line: "s. 42, ch. 2025-22"; Chapter 2025-22, Laws of Florida: "shall take effect July 1, 2025." The registration duty predates this; the current wording is in force from that date.
        effectiveFrom: '2025-07-01',
        effectiveTo: null,
        verifiedAt: CONFIRMATION?.on ?? '',
        verifiedBy: CONFIRMATION?.by ?? '',
        draftedBy: DRAFTED_BY,
        source: {
          url: 'https://www.flsenate.gov/Laws/Statutes/2025/496.405',
          contentHash: 'd71e0028021aed1a6fe2ec90bdff03d1902b1ba58ab6f6606b09bbe1ee90a902',
          retrievedAt: RETRIEVED,
          quotedText:
            'A charitable organization or sponsor, unless exempted pursuant to s. 496.406, which intends to solicit contributions in or from this state by any means or have funds solicited on its behalf by any other person, charitable organization, sponsor, commercial co-venturer, or professional solicitor, or that participates in a charitable sales promotion or sponsor sales promotion, must, before engaging in any of these activities, file an initial registration statement, which includes an attestation statement, and a renewal statement annually thereafter, with the department.',
        },
        reviewBy: CONFIRMATION ? REVIEW_BY : '',
        supersedes: null,
        changeReason: null,
        changeKind: null,
      },
      {
        clauseId: 'solicitation.point_of_solicitation_disclosures',
        version: 1,
        status: CONFIRMATION ? 'published' : 'draft',
        dimension: 'solicitation',
        verb: 'send_solicitation',
        when: { kind: 'always' },
        effect: 'require',
        requires: [
          { kind: 'content_field', field: 'organizationNameAndState' },
          { kind: 'content_field', field: 'solicitationPurpose' },
        ],
        authority: {
          citation: 's. 496.411(2)(a) and (b), F.S.',
          requirement:
            'Every solicitation in Florida must disclose the name of the organization and the state of its principal place of business, and describe the purpose of the solicitation; further items are due on request.',
          url: 'https://www.flsenate.gov/Laws/Statutes/2025/496.411',
        },
        // History line: "s. 21, ch. 2024-137"; Chapter 2024-137, Laws of Florida, section 27: "this act shall take effect July 1, 2024." The disclosure duty predates this; the current wording is in force from that date.
        effectiveFrom: '2024-07-01',
        effectiveTo: null,
        verifiedAt: CONFIRMATION?.on ?? '',
        verifiedBy: CONFIRMATION?.by ?? '',
        draftedBy: DRAFTED_BY,
        source: {
          url: 'https://www.flsenate.gov/Laws/Statutes/2025/496.411',
          contentHash: '507579c5b9c68ab8d0a5bc7d6df7e7e52951e31d87883969a47c6ad2e0437d98',
          retrievedAt: RETRIEVED,
          quotedText:
            'A charitable organization or sponsor soliciting in this state must include all of the following disclosures at the point of solicitation: (a) The name of the charitable organization or sponsor and state of the principal place of business of the charitable organization or sponsor. (b) A description of the purpose or purposes for which the solicitation is being made.',
        },
        reviewBy: CONFIRMATION ? REVIEW_BY : '',
        supersedes: null,
        changeReason: null,
        changeKind: null,
      },
      {
        clauseId: 'solicitation.registration_statement',
        version: 1,
        status: CONFIRMATION ? 'published' : 'draft',
        dimension: 'solicitation',
        verb: 'send_solicitation',
        when: { kind: 'always' },
        effect: 'require',
        requires: [
          {
            kind: 'disclosure_text',
            text: 'A COPY OF THE OFFICIAL REGISTRATION AND FINANCIAL INFORMATION MAY BE OBTAINED FROM THE DIVISION OF CONSUMER SERVICES BY CALLING TOLL-FREE WITHIN THE STATE. REGISTRATION DOES NOT IMPLY ENDORSEMENT, APPROVAL, OR RECOMMENDATION BY THE STATE.',
          },
          { kind: 'content_field', field: 'fdacsContactLine' },
        ],
        authority: {
          citation: 's. 496.411(3), F.S.',
          requirement:
            "A registered charitable organization must conspicuously display the statutory registration statement, with the division's toll-free number and website, on every solicitation, confirmation, receipt, or reminder of a contribution, including any web page that takes contributions. On a solicitation.",
          url: 'https://www.flsenate.gov/Laws/Statutes/2025/496.411',
        },
        // History line: "s. 21, ch. 2024-137"; Chapter 2024-137, Laws of Florida, section 27: "this act shall take effect July 1, 2024." The disclosure duty predates this; the current wording is in force from that date.
        effectiveFrom: '2024-07-01',
        effectiveTo: null,
        verifiedAt: CONFIRMATION?.on ?? '',
        verifiedBy: CONFIRMATION?.by ?? '',
        draftedBy: DRAFTED_BY,
        source: {
          url: 'https://www.flsenate.gov/Laws/Statutes/2025/496.411',
          contentHash: '47737a1e22226a1a8c29d7d7f30143caae034a5b894a69f78b7271819d8c1673',
          retrievedAt: RETRIEVED,
          quotedText:
            'Every charitable organization or sponsor that is required to register under s. 496.405 or is exempt under s. 496.406(1)(d) shall conspicuously display the following statement on every solicitation, confirmation, receipt, or reminder of a contribution: "A COPY OF THE OFFICIAL REGISTRATION AND FINANCIAL INFORMATION MAY BE OBTAINED FROM THE DIVISION OF CONSUMER SERVICES BY CALLING TOLL-FREE WITHIN THE STATE. REGISTRATION DOES NOT IMPLY ENDORSEMENT, APPROVAL, OR RECOMMENDATION BY THE STATE." The statement must include a toll-free number and website for the division which can be used to obtain the registration information. If the solicitation consists of more than one piece, the statement must be displayed prominently in the solicitation materials. If the solicitation occurs on a website, the statement must be conspicuously displayed on any web page that identifies a mailing address where contributions are to be sent, identifies a telephone number to call to process contributions, or provides for online processing of contributions.',
        },
        reviewBy: CONFIRMATION ? REVIEW_BY : '',
        supersedes: null,
        changeReason: null,
        changeKind: null,
      },
      {
        clauseId: 'receipting.registration_statement',
        version: 1,
        status: CONFIRMATION ? 'published' : 'draft',
        dimension: 'receipting',
        verb: 'issue_donation_acknowledgment',
        when: { kind: 'always' },
        effect: 'require',
        requires: [
          {
            kind: 'disclosure_text',
            text: 'A COPY OF THE OFFICIAL REGISTRATION AND FINANCIAL INFORMATION MAY BE OBTAINED FROM THE DIVISION OF CONSUMER SERVICES BY CALLING TOLL-FREE WITHIN THE STATE. REGISTRATION DOES NOT IMPLY ENDORSEMENT, APPROVAL, OR RECOMMENDATION BY THE STATE.',
          },
          { kind: 'content_field', field: 'fdacsContactLine' },
        ],
        authority: {
          citation: 's. 496.411(3), F.S.',
          requirement:
            "A registered charitable organization must conspicuously display the statutory registration statement, with the division's toll-free number and website, on every solicitation, confirmation, receipt, or reminder of a contribution, including any web page that takes contributions. On a confirmation, receipt, or reminder of a contribution, so on every acknowledgment.",
          url: 'https://www.flsenate.gov/Laws/Statutes/2025/496.411',
        },
        // History line: "s. 21, ch. 2024-137"; Chapter 2024-137, Laws of Florida, section 27: "this act shall take effect July 1, 2024." The disclosure duty predates this; the current wording is in force from that date.
        effectiveFrom: '2024-07-01',
        effectiveTo: null,
        verifiedAt: CONFIRMATION?.on ?? '',
        verifiedBy: CONFIRMATION?.by ?? '',
        draftedBy: DRAFTED_BY,
        source: {
          url: 'https://www.flsenate.gov/Laws/Statutes/2025/496.411',
          contentHash: '47737a1e22226a1a8c29d7d7f30143caae034a5b894a69f78b7271819d8c1673',
          retrievedAt: RETRIEVED,
          quotedText:
            'Every charitable organization or sponsor that is required to register under s. 496.405 or is exempt under s. 496.406(1)(d) shall conspicuously display the following statement on every solicitation, confirmation, receipt, or reminder of a contribution: "A COPY OF THE OFFICIAL REGISTRATION AND FINANCIAL INFORMATION MAY BE OBTAINED FROM THE DIVISION OF CONSUMER SERVICES BY CALLING TOLL-FREE WITHIN THE STATE. REGISTRATION DOES NOT IMPLY ENDORSEMENT, APPROVAL, OR RECOMMENDATION BY THE STATE." The statement must include a toll-free number and website for the division which can be used to obtain the registration information. If the solicitation consists of more than one piece, the statement must be displayed prominently in the solicitation materials. If the solicitation occurs on a website, the statement must be conspicuously displayed on any web page that identifies a mailing address where contributions are to be sent, identifies a telephone number to call to process contributions, or provides for online processing of contributions.',
        },
        reviewBy: CONFIRMATION ? REVIEW_BY : '',
        supersedes: null,
        changeReason: null,
        changeKind: null,
      },
      {
        clauseId: 'receipting.registration_number',
        version: 1,
        status: CONFIRMATION ? 'published' : 'draft',
        dimension: 'receipting',
        verb: 'issue_donation_acknowledgment',
        when: { kind: 'always' },
        effect: 'require',
        requires: [{ kind: 'content_field', field: 'fdacsRegistrationNumber' }],
        authority: {
          citation: 's. 496.411(6), F.S.',
          requirement:
            'A registered charitable organization must conspicuously display its department-issued registration number on every printed solicitation, written confirmation, receipt, or reminder of a contribution.',
          url: 'https://www.flsenate.gov/Laws/Statutes/2025/496.411',
        },
        // History line: "s. 21, ch. 2024-137"; Chapter 2024-137, Laws of Florida, section 27: "this act shall take effect July 1, 2024." The disclosure duty predates this; the current wording is in force from that date.
        effectiveFrom: '2024-07-01',
        effectiveTo: null,
        verifiedAt: CONFIRMATION?.on ?? '',
        verifiedBy: CONFIRMATION?.by ?? '',
        draftedBy: DRAFTED_BY,
        source: {
          url: 'https://www.flsenate.gov/Laws/Statutes/2025/496.411',
          contentHash: '1deeb3ee1983c61205ead2a91f8e34d9734cbc9f927407aa7239612628ca4f41',
          retrievedAt: RETRIEVED,
          quotedText:
            "Each charitable organization or sponsor that is required to register under s. 496.405 shall conspicuously display the organization or sponsor's registration number issued by the department under this chapter on every printed solicitation, written confirmation, receipt, or reminder of a contribution. If the solicitation consists of more than a single item, the statement shall be displayed prominently in the solicitation materials.",
        },
        reviewBy: CONFIRMATION ? REVIEW_BY : '',
        supersedes: null,
        changeReason: null,
        changeKind: null,
      },
      {
        clauseId: 'solicitation.web_registration_statement',
        version: 1,
        status: CONFIRMATION ? 'published' : 'draft',
        dimension: 'solicitation',
        verb: 'publish_public_field',
        when: { kind: 'always' },
        effect: 'require',
        requires: [
          {
            kind: 'disclosure_text',
            text: 'A COPY OF THE OFFICIAL REGISTRATION AND FINANCIAL INFORMATION MAY BE OBTAINED FROM THE DIVISION OF CONSUMER SERVICES BY CALLING TOLL-FREE WITHIN THE STATE. REGISTRATION DOES NOT IMPLY ENDORSEMENT, APPROVAL, OR RECOMMENDATION BY THE STATE.',
          },
        ],
        authority: {
          citation: 's. 496.411(3), F.S.',
          requirement:
            "A registered charitable organization must conspicuously display the statutory registration statement, with the division's toll-free number and website, on every solicitation, confirmation, receipt, or reminder of a contribution, including any web page that takes contributions. On a web page that identifies where to send contributions or provides for online processing of contributions, which a published giving path is.",
          url: 'https://www.flsenate.gov/Laws/Statutes/2025/496.411',
        },
        // History line: "s. 21, ch. 2024-137"; Chapter 2024-137, Laws of Florida, section 27: "this act shall take effect July 1, 2024." The disclosure duty predates this; the current wording is in force from that date.
        effectiveFrom: '2024-07-01',
        effectiveTo: null,
        verifiedAt: CONFIRMATION?.on ?? '',
        verifiedBy: CONFIRMATION?.by ?? '',
        draftedBy: DRAFTED_BY,
        source: {
          url: 'https://www.flsenate.gov/Laws/Statutes/2025/496.411',
          contentHash: '47737a1e22226a1a8c29d7d7f30143caae034a5b894a69f78b7271819d8c1673',
          retrievedAt: RETRIEVED,
          quotedText:
            'Every charitable organization or sponsor that is required to register under s. 496.405 or is exempt under s. 496.406(1)(d) shall conspicuously display the following statement on every solicitation, confirmation, receipt, or reminder of a contribution: "A COPY OF THE OFFICIAL REGISTRATION AND FINANCIAL INFORMATION MAY BE OBTAINED FROM THE DIVISION OF CONSUMER SERVICES BY CALLING TOLL-FREE WITHIN THE STATE. REGISTRATION DOES NOT IMPLY ENDORSEMENT, APPROVAL, OR RECOMMENDATION BY THE STATE." The statement must include a toll-free number and website for the division which can be used to obtain the registration information. If the solicitation consists of more than one piece, the statement must be displayed prominently in the solicitation materials. If the solicitation occurs on a website, the statement must be conspicuously displayed on any web page that identifies a mailing address where contributions are to be sent, identifies a telephone number to call to process contributions, or provides for online processing of contributions.',
        },
        reviewBy: CONFIRMATION ? REVIEW_BY : '',
        supersedes: null,
        changeReason: null,
        changeKind: null,
      },
    ],
    disabledVerbs: [],
  });
}

export const US_FL: JurisdictionPack = usFlPack(CONFIRMATION);
