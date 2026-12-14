/**
 * Default fixture pages (Programs + Grants) for Canonical Stencil Studio.
 */
import type { MockupStudioPageSpec } from './canonicalMockupSpecAdapter';

export const DEFAULT_MOCKUP_PAGES_PROGRAMS_GRANTS: readonly MockupStudioPageSpec[] = [
  {
    page: 'programs',
    title: 'Programs',
    subtitle: 'The work you deliver, and its connected funding across every workspace.',
    freshness: 'Fixture preview on production components',
    brief:
      '3 active programs serve 214 neighbors, with Youth Mentoring connected to 2 active grants and 38 designated gifts.',
    cards: [
      {
        key: 'directory',
        title: 'Programs (01 Ledger)',
        page: 'programs',
        faceStencil: 'roster',
        wide: true,
        figure: '214 enrolled',
        chip: '3 active',
        line: 'Youth Mentoring (94) · After School (82) · Family Care (38)',
        popupSentence:
          'Every program you run, with enrollment, budget deployment, and connected funding.',
        popupSource:
          'Program roster, service sessions, and approved grant allocations in this workspace.',
        popupSpec: {
          stencil: 'ledger',
          page: 'programs',
          primary: {
            figure: '214 enrolled',
            label: 'Across 3 active programs (88% of annual target)',
            status: 'On pace',
          },
          secondary: [
            { label: 'Youth Mentoring', value: '94 youth · Sep 2027' },
            { label: '90-day spend', value: '$38,400 verified' },
            { label: 'Verified outcomes', value: '78 milestones met' },
          ],
          filters: ['All programs (3)', 'Youth Mentoring', 'After School', 'Family Care'],
          columns: ['Program', 'Lead', 'Enrolled', 'Budget Deployed', 'Funded Through', 'Status'],
          rows: [
            {
              cells: [
                'Youth Mentoring',
                'Maya Lin',
                '94',
                '$112,500 / $164,500',
                'Sep 30, 2027',
                'Active',
              ],
              selected: true,
              hopPage: 'programs',
              hopCardKey: 'dossier',
            },
            {
              cells: [
                'After School Lab',
                'Carlos Vega',
                '82',
                '$64,200 / $80,000',
                'Dec 31, 2026',
                'Cliff in 23d',
              ],
              hopPage: 'programs',
              hopCardKey: 'funding',
            },
            {
              cells: [
                'Confidential Family Care',
                'Restricted',
                '38 (Aggregate)',
                '$91,500 / $120,000',
                'Jun 30, 2027',
                'Tier 1 Shield',
              ],
            },
          ],
        },
        links: [
          {
            id: 'prog-to-grants',
            targetPage: 'grants',
            targetCardKey: 'awards',
            workspaceLabel: 'Grants',
            detail: '2 Awards · $140,000',
          },
          {
            id: 'prog-to-donors',
            targetPage: 'donors',
            targetCardKey: 'giving',
            workspaceLabel: 'Donors',
            detail: '38 Designated Gifts · $24,500',
          },
          {
            id: 'prog-to-finances',
            targetPage: 'finances',
            targetCardKey: 'funds',
            workspaceLabel: 'Finances',
            detail: 'Youth Fund · $52,000 remaining',
          },
        ],
      },
      {
        key: 'funding',
        title: 'Funded through (03 Schedule)',
        page: 'programs',
        faceStencil: 'chart',
        wide: true,
        figure: 'Sep 2027',
        chip: '1 cliff in 23d',
        warn: true,
        line: 'Approved grant windows and partner volunteer shifts',
        popupSentence:
          'How far approved grant allocations cover each program alongside upcoming shifts.',
        popupSource: 'End dates from approved grant allocations and bilateral shift holds.',
        popupSpec: {
          stencil: 'schedule',
          page: 'programs',
          primary: {
            figure: 'Sep 30, 2027',
            label: 'Youth Mentoring runway · After School Lab cliff in 23 days',
            status: '1 cliff due soon',
            warn: true,
          },
          secondary: [
            { label: 'Youth Mentoring', value: '10 mo covered' },
            { label: 'After School Lab', value: 'Ends Dec 31' },
            { label: 'Partner VTO Shift', value: 'Sat Dec 14 · 15 spots' },
          ],
          lanes: [
            {
              label: 'Youth Mentoring · Funded through Sep 30, 2027 ($164,500)',
              badge: '10 mo runway',
              pct: 82,
            },
            {
              label: 'After School Lab · Grant window ends Dec 31, 2026 ($80,000)',
              badge: 'Cliff in 23d',
              pct: 24,
              warn: true,
            },
            {
              label: 'Sat Dec 14 · Acme CSR Career Day Mentor Shift (15 / 20 spots)',
              badge: '5 spots open',
              pct: 75,
            },
          ],
        },
        links: [
          {
            id: 'sched-to-grants',
            targetPage: 'grants',
            targetCardKey: 'awards',
            workspaceLabel: 'Grants',
            detail: '2 Active Awards · $140,000',
          },
          {
            id: 'sched-to-finances',
            targetPage: 'finances',
            targetCardKey: 'funds',
            workspaceLabel: 'Finances',
            detail: 'Restricted Fund Spend-Down',
          },
        ],
      },
      {
        key: 'dossier',
        title: 'Youth Mentoring (05 Dossier)',
        page: 'programs',
        faceStencil: 'figure',
        figure: '78 outcomes',
        chip: '91% met',
        line: 'Single-entity record across enrollment, grants, and gifts',
        popupSentence:
          'Canonical single-entity profile uniting program delivery, outcomes, and funding.',
        popupSource:
          'Verified program assertions, logged outcomes, and restricted fund allocations.',
        popupSpec: {
          stencil: 'dossier',
          page: 'programs',
          primary: {
            figure: '94 youth',
            label: '78 matched 1:1 with verified school attendance milestone',
            status: 'Funded to Sep 2027',
          },
          secondary: [
            { label: 'Grant awards', value: '$140,000 (2 awards)' },
            { label: 'Designated gifts', value: '$24,500 (38 gifts)' },
            { label: 'Restricted left', value: '$52,000 available' },
          ],
          assertions: [
            {
              label: 'Program Lead',
              value: 'Maya Lin · East Bay High Schools',
              cite: 'Team Roster',
            },
            {
              label: 'FY26 Outcomes',
              value: '78 youth completed 14-day mentoring plan (91%)',
              cite: 'Outcome Ledger',
            },
            {
              label: 'Audited Spend',
              value: '$112,500 verified in QuickBooks class ledger',
              cite: 'Books Sync',
            },
            {
              label: 'Confidentiality',
              value: 'Minor PII gated to Tier 1-2 staff; aggregates elsewhere',
              cite: 'Role Policy',
            },
          ],
        },
        links: [
          {
            id: 'dossier-to-grants',
            targetPage: 'grants',
            targetCardKey: 'awards',
            workspaceLabel: 'Grants',
            detail: '2 Awards · 1 Report Staged',
          },
          {
            id: 'dossier-to-donors',
            targetPage: 'donors',
            targetCardKey: 'giving',
            workspaceLabel: 'Donors',
            detail: '38 Designated Gifts · $24,500',
          },
          {
            id: 'dossier-to-finances',
            targetPage: 'finances',
            targetCardKey: 'funds',
            workspaceLabel: 'Finances',
            detail: 'Youth Fund · $52,000 left',
          },
        ],
      },
    ],
  },
];
