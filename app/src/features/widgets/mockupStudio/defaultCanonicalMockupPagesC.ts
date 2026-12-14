/**
 * Default fixture page (Compliance) for Canonical Stencil Studio.
 */
import type { MockupStudioPageSpec } from './canonicalMockupSpecAdapter';

export const DEFAULT_MOCKUP_PAGES_COMPLIANCE: readonly MockupStudioPageSpec[] = [
  {
    page: 'grants',
    title: 'Grants',
    subtitle: 'Opportunities, applications, awards, and human-approved funder reports.',
    freshness: '2 deadlines in next 30 days',
    brief:
      '$140,000 across 2 active awards backs Youth Mentoring, and 1 Q4 report is staged for human sign-off.',
    cards: [
      {
        key: 'awards',
        title: 'Awards & approvals (02 Pipeline)',
        page: 'grants',
        faceStencil: 'pipeline',
        wide: true,
        figure: '$140,000',
        chip: '1 report staged',
        warn: true,
        line: 'Bay Area Youth Fund ($100K) · CA Youth Grant ($40K)',
        popupSentence:
          'Active awards funding Youth Mentoring and staged submissions awaiting sign-off.',
        popupSource: 'Award notices, application records, and audited financial statements.',
        popupSpec: {
          stencil: 'pipeline',
          page: 'grants',
          primary: {
            figure: '$140,000',
            label: '2 active awards backing Youth Mentoring',
            status: '1 report staged',
            warn: true,
          },
          secondary: [
            { label: 'Bay Area Youth Fund', value: '$100,000 · Tranche 2' },
            { label: 'CA Youth Grant', value: '$40,000 · Active' },
            { label: 'Next deadline', value: 'Jan 15, 2027' },
          ],
          stages: [
            { label: 'Matches', count: 3, amount: '$95K' },
            { label: 'Drafting', count: 1, amount: '$50K' },
            { label: 'Needs Sign-off', count: 1, amount: '$70K', current: true },
            { label: 'Active Awards', count: 2, amount: '$140K' },
          ],
          decisions: [
            {
              title: 'Submit Q4 Outcome & Financial Report · Bay Area Youth Fund',
              meta: 'Named Approver: Executive Director · Figures tied to FY25 Audit & QBO',
              before: 'Q4 Report staged · Tranche 2 ($70,000) held pending submission',
              after: 'Locks section snapshot, delivers sealed packet, unlocks $70,000 Tranche 2',
              cta: 'Approve & Submit Report',
            },
          ],
        },
        links: [
          {
            id: 'grants-to-prog',
            targetPage: 'programs',
            targetCardKey: 'dossier',
            workspaceLabel: 'Programs',
            detail: 'Youth Mentoring · 78 outcomes',
          },
          {
            id: 'grants-to-fin',
            targetPage: 'finances',
            targetCardKey: 'funds',
            workspaceLabel: 'Finances',
            detail: '$72,000 verified spend on Award #204',
          },
        ],
      },
    ],
  },
  {
    page: 'verification',
    title: 'Compliance',
    subtitle: 'Federal and California pack verification and immutable governance receipts.',
    freshness: 'US-FED + US-CA current',
    brief:
      '11 of 11 federal and California charitable clauses are verified, with 19 signed governance receipts.',
    cards: [
      {
        key: 'obligations',
        title: 'Jurisdiction Checks (04 Compliance)',
        page: 'verification',
        faceStencil: 'checklist',
        figure: '11 of 11',
        chip: 'AB 488 OK',
        line: 'IRS Pub 78, CA AB 488, and AG Form RRF-1',
        popupSentence: 'Live US-FED and California checks evaluated inside the write gate.',
        popupSource: 'US Federal and California jurisdiction packs v2026.11.',
        popupSpec: {
          stencil: 'compliance',
          page: 'verification',
          primary: {
            figure: '11 of 11',
            label: 'Federal and California charitable clauses current',
            status: 'AB 488 Verified',
          },
          secondary: [
            { label: 'IRS Pub 78', value: '501(c)(3) Active' },
            { label: 'CA AG Form RRF-1', value: 'Current FY26' },
            { label: 'Audit tie-out', value: '$0 variance' },
          ],
          checks: [
            {
              title: 'IRS Pub 78 & California AB 488 Standing',
              detail: 'Checked automatically before disbursements and CSR matches',
              status: 'Verified',
            },
            {
              title: 'Tier 1 Survivor & Minor Confidentiality Gate',
              detail: 'Board, donor, and funder views receive aggregates only',
              status: 'Enforced',
            },
          ],
        },
        links: [
          {
            id: 'comp-to-fin',
            targetPage: 'finances',
            targetCardKey: 'funds',
            workspaceLabel: 'Finances',
            detail: 'Restricted Funds 100% Backed',
          },
        ],
      },
      {
        key: 'trail',
        title: 'Governance Trail (07 Audit Stream)',
        page: 'verification',
        faceStencil: 'feed',
        figure: '19 receipts',
        chip: 'SHA-256',
        line: 'Human approvals and connector sync receipts',
        popupSentence: 'Every human approval, policy evaluation, and sync recorded with receipts.',
        popupSource: 'Immutable governed_actions and governance event ledger.',
        popupSpec: {
          stencil: 'stream',
          page: 'verification',
          primary: {
            figure: '19 receipts',
            label: '100% of writes carry named principal and policy evaluation',
            status: 'Zero bypasses',
          },
          secondary: [
            { label: 'Human approvals', value: '7 signed' },
            { label: 'Connector syncs', value: '12 completed' },
            { label: 'Unapproved writes', value: '0' },
          ],
          events: [
            {
              title: 'Executive Director Approved Bay Area Youth Fund Q4 Packet',
              detail: 'US-FED + US-CA evaluated · Section snapshot locked',
              when: 'Today 11:42 AM · #8f2c',
            },
            {
              title: 'QuickBooks Online + Zeffy Sync Reconciled',
              detail: 'Preserved operator program overlays across 38 gifts',
              when: 'Today 09:15 AM · #419a',
            },
          ],
        },
        links: [
          {
            id: 'trail-to-grants',
            targetPage: 'grants',
            targetCardKey: 'awards',
            workspaceLabel: 'Grants',
            detail: 'Awards & Obligations',
          },
        ],
      },
    ],
  },
];
