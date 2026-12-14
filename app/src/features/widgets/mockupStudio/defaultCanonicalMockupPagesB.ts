/**
 * Default fixture pages (Donors + Finances + Compliance) for Canonical Stencil Studio.
 */
import type { MockupStudioPageSpec } from './canonicalMockupSpecAdapter';

export const DEFAULT_MOCKUP_PAGES_DONORS_FINANCE: readonly MockupStudioPageSpec[] = [
  {
    page: 'donors',
    title: 'Donors',
    subtitle: 'Relationships, designated giving history, and CSV intake.',
    freshness: 'Gifts synced 8m ago',
    brief:
      '38 completed gifts designated to Youth Mentoring total $24,500 YTD, with 312 CSV rows ready to review.',
    cards: [
      {
        key: 'giving',
        title: 'Giving this year (01 Ledger)',
        page: 'donors',
        faceStencil: 'chart',
        wide: true,
        figure: '$24,500',
        chip: '38 gifts',
        line: 'Designated to Youth Mentoring (+18% vs prior year)',
        popupSentence: 'Completed gifts designated to Youth Mentoring since January 1.',
        popupSource: 'Completed gifts from Zeffy sync, CSV import, and CSR clearinghouse.',
        popupSpec: {
          stencil: 'ledger',
          page: 'donors',
          primary: {
            figure: '$24,500',
            label: '38 completed gifts in 2026 (+18% vs prior year)',
            status: '3 need thank-you',
            warn: true,
          },
          secondary: [
            { label: 'Median gift', value: '$250' },
            { label: 'Retention', value: '74% came back' },
            { label: 'Corporate match', value: '$2,500 staged' },
          ],
          filters: ['Youth Mentoring (38)', 'Needs thank-you (3)', '$1,000+ Major (6)'],
          columns: ['Donor / Household', 'Received', 'Gift', 'Deductible', 'Source', 'Status'],
          rows: [
            {
              cells: [
                'Priya & Rohan Patel',
                'Dec 04, 2026',
                '$5,000',
                '$5,000',
                'Zeffy Sync',
                'Draft ready',
              ],
              selected: true,
            },
            {
              cells: [
                'Acme Impact CSR Match',
                'Dec 02, 2026',
                '$2,500',
                '$2,500',
                'CSR Clearinghouse',
                'Staged w/ VTO',
              ],
            },
          ],
        },
        links: [
          {
            id: 'donors-to-prog',
            targetPage: 'programs',
            targetCardKey: 'directory',
            workspaceLabel: 'Programs',
            detail: 'Youth Mentoring · 94 enrolled',
          },
          {
            id: 'donors-to-fin',
            targetPage: 'finances',
            targetCardKey: 'funds',
            workspaceLabel: 'Finances',
            detail: 'Youth Restricted Fund',
          },
        ],
      },
      {
        key: 'intake',
        title: 'CSV Intake Bridge (06 Guided Flow)',
        page: 'donors',
        faceStencil: 'setup',
        figure: '312 rows',
        chip: '14 merged',
        line: 'Multi-source import with zero fabricated emails',
        popupSentence: 'Preview multi-source gift rows and household merges before saving.',
        popupSource: 'Canonical CSV preview (nothing written until operator confirmation).',
        popupSpec: {
          stencil: 'flow',
          page: 'donors',
          primary: {
            figure: '312 rows',
            label: '$84,210 across Keela and Paybee exports · 14 duplicates merged',
            status: 'Ready to confirm',
          },
          secondary: [
            { label: 'Households merged', value: '14 duplicates' },
            { label: 'Fabricated emails', value: '0 (null kept)' },
            { label: 'Program tags', value: '100% mapped' },
          ],
          steps: ['1. Source CSVs', '2. Deduplicate (14)', '3. Review Diff (312)', '4. Receipt'],
          flowSummary: '312 verified gift rows ready for canonical persistence',
          flowDetail: 'Persists with operator attribution and SHA-256 mapping receipt.',
          flowCta: 'Confirm & Persist 312 Rows',
        },
        links: [
          {
            id: 'flow-to-giving',
            targetPage: 'donors',
            targetCardKey: 'giving',
            workspaceLabel: 'Donors',
            detail: 'Youth Mentoring Giving ($24,500)',
          },
        ],
      },
    ],
  },
  {
    page: 'finances',
    title: 'Finances',
    subtitle: 'Cash accounts, restricted funds, and grant spend-down.',
    freshness: 'Books synced',
    brief:
      '$52,000 remains available in the Youth Mentoring restricted fund across 2 awards and 38 gifts.',
    cards: [
      {
        key: 'funds',
        title: 'Restricted funds (01 Ledger)',
        page: 'finances',
        faceStencil: 'chart',
        wide: true,
        figure: '$52,000',
        chip: '100% cash backed',
        line: 'Remaining of $164,500 restricted inflows for Youth Mentoring',
        popupSentence: 'Restricted grant allocations and designated gifts available to spend.',
        popupSource: 'QuickBooks Online sync (operator program overlays preserved) and awards.',
        popupSpec: {
          stencil: 'ledger',
          page: 'finances',
          primary: {
            figure: '$52,000',
            label: 'Remaining of $164,500 restricted inflows (68% deployed)',
            status: 'Zero clawback risk',
          },
          secondary: [
            { label: 'Grant allocations', value: '$140,000' },
            { label: 'Designated gifts', value: '$24,500' },
            { label: 'Uncoded charges', value: '2 items ($640)' },
          ],
          filters: ['Youth Mentoring Fund', 'All Restricted (4)', 'Operating Unrestricted'],
          columns: ['Source', 'Allocated', 'Spent YTD', 'Remaining', 'End Date', 'Status'],
          rows: [
            {
              cells: [
                'Bay Area Youth Fund (#204)',
                '$100,000',
                '$72,000',
                '$28,000',
                'Sep 30, 2027',
                'Verified',
              ],
              selected: true,
              hopPage: 'grants',
              hopCardKey: 'awards',
            },
            {
              cells: [
                '38 Designated Donor Gifts',
                '$24,500',
                '$16,000',
                '$8,500',
                'No expiry',
                'Reconciled',
              ],
              hopPage: 'donors',
              hopCardKey: 'giving',
            },
          ],
        },
        links: [
          {
            id: 'fin-to-prog',
            targetPage: 'programs',
            targetCardKey: 'directory',
            workspaceLabel: 'Programs',
            detail: 'Youth Mentoring · 94 enrolled',
          },
          {
            id: 'fin-to-grants',
            targetPage: 'grants',
            targetCardKey: 'awards',
            workspaceLabel: 'Grants',
            detail: '2 Active Awards · $140,000',
          },
          {
            id: 'fin-to-donors',
            targetPage: 'donors',
            targetCardKey: 'giving',
            workspaceLabel: 'Donors',
            detail: '38 Designated Gifts · $24,500',
          },
        ],
      },
    ],
  },
];
