import { BookOpen, CalendarDays, Clock, FileText, ListChecks, TrendingUp } from 'lucide-react';
import { cardRegistry, cardSize as s } from '@features/widgets';
import type { CardModule } from '@features/widgets';
import { makeCommunityCard, useDemoApproval } from './communityCenterCardFactory';
import { COMMUNITY_ROOM_TABS, type CommunityRoomSpec } from './workspaceGridTypes';

const GRANTS_MODULES: readonly CardModule[] = [
  makeCommunityCard({
    key: 'applications',
    title: 'Pipeline',
    page: 'grants',
    group: 'grants',
    icon: TrendingUp,
    defaultSize: s(4, 1),
    presets: [s(2, 1), s(4, 1)],
    pill: 'Live board',
    pillOk: true,
    sub: 'Click any stage to inspect NOFO clauses, owner, and cited source documents.',
    sentence: '$485,000 in active grants across five stages.',
    source: 'Grants pipeline + Submittable import',
    stencil: {
      kind: 'pipeline',
      useModel: () => ({
        line: '$485K across 12 active grants in five stages.',
        zeroLine: 'No active grants in the pipeline.',
        stages: [
          { id: 'matched', label: 'Matched', count: 4, amount: '$210K' },
          { id: 'drafting', label: 'Drafting', count: 2, amount: '$140K' },
          { id: 'review', label: 'Needs ED OK', count: 1, amount: '$125K' },
          { id: 'submitted', label: 'Submitted', count: 2, amount: '$180K' },
          { id: 'awarded', label: 'Awarded', count: 3, amount: '$260K' },
        ],
      }),
    },
    detailCols: ['Grant', 'Stage', 'Amount', 'Next Step'],
    detailRows: [
      ['CA Youth & Family Center', 'Needs ED OK', '$125,000', 'Christina review due Dec 17'],
      ['Kaiser East Bay Wellness', 'Drafting', '$45,000', 'Phil drafted 3/4 answers'],
      ['Alameda Nutrition MLF-014', 'Awarded', '$125,000', 'Q4 meal log due Jan 12'],
    ],
  }),
  makeCommunityCard({
    key: 'deadlines',
    title: 'Deadlines',
    page: 'grants',
    group: 'grants',
    icon: CalendarDays,
    defaultSize: s(1, 1),
    presets: [s(1, 1), s(2, 1)],
    pill: 'Dec 17',
    sub: 'Upcoming submissions and post-award reports.',
    sentence: 'CA Youth & Family Center closes Dec 17.',
    source: 'Grant calendar + Award clauses',
    stencil: {
      kind: 'calendar',
      useModel: () => ({
        week: [
          { date: '2026-12-14', weekday: 'M', day: 14, count: 0, today: true },
          { date: '2026-12-15', weekday: 'T', day: 15, count: 0 },
          { date: '2026-12-16', weekday: 'W', day: 16, count: 1 },
          { date: '2026-12-17', weekday: 'T', day: 17, count: 1 },
          { date: '2026-12-18', weekday: 'F', day: 18, count: 0 },
          { date: '2026-12-19', weekday: 'S', day: 19, count: 0 },
          { date: '2026-12-20', weekday: 'S', day: 20, count: 0 },
        ],
        entries: [
          {
            id: 'ca-youth',
            title: 'CA Youth',
            detail: 'NOFO §4.2',
            date: '2026-12-17',
            when: 'Dec 17',
          },
          {
            id: 'alameda-q4',
            title: 'Alameda Q4',
            detail: 'Award §3',
            date: '2026-01-12',
            when: 'Jan 12',
          },
        ],
        zeroLine: 'No open grant deadlines.',
      }),
    },
    detailCols: ['Obligation', 'Clause', 'Evidence', 'Due'],
    detailRows: [
      ['CA Youth Application', 'NOFO §4.2', '990 + Tutoring outcomes', 'Dec 17'],
      ['Alameda Q4 Meal Report', 'Award §3', '142 weekly households', 'Jan 12'],
    ],
  }),
  makeCommunityCard({
    key: 'draft',
    title: 'Application in progress',
    page: 'grants',
    group: 'grants',
    icon: FileText,
    defaultSize: s(2, 2),
    presets: [s(2, 1), s(2, 2)],
    pill: 'Needs ED OK',
    approvable: true,
    sub: 'CA Youth & Family Center ($125K) narrative and budget grounded in center records.',
    sentence: 'All four NOFO prompts cite verified center records.',
    source: 'Answer Library + Drive NOFO PDF',
    stencil: {
      kind: 'checklist',
      useModel: () => {
        const { approvedKeys } = useDemoApproval();
        const isApproved = approvedKeys.has('draft');
        return {
          done: isApproved ? 4 : 3,
          total: 4,
          zeroLine: 'No grant applications currently in progress.',
          items: [
            {
              id: 'need',
              title: '§4.1 Neighborhood Need (94607)',
              detail: 'Alameda Intake + Pantry Log',
              state: 'done' as const,
            },
            {
              id: 'outcomes',
              title: '§4.2 Reading Gains (84%)',
              detail: 'Reading Lab Fall Assessments',
              state: 'done' as const,
            },
            {
              id: 'budget',
              title: '§4.3 Line-Item Budget (FY25 990)',
              detail: 'QuickBooks + Measure Y split',
              state: 'done' as const,
            },
            {
              id: 'ed-ok',
              title: 'ED Sign-Off & Submittable Upload',
              detail: 'CA Youth & Family Center ($125K)',
              state: isApproved ? ('done' as const) : ('due' as const),
              due: isApproved ? undefined : 'Dec 17',
            },
          ],
          action: { label: 'Review application' },
        };
      },
    },
    detailCols: ['Prompt', 'Word Count', 'Grounded In', 'Gate'],
    detailRows: [
      ['Neighborhood Need', '440 / 500', 'Alameda Intake + Pantry Log', 'Verified'],
      ['Youth Outcomes', '390 / 400', 'Reading Lab Fall Assessments', 'Verified'],
      ['Line-Item Budget', '12 lines', 'QuickBooks + Measure Y split', 'Needs ED OK'],
    ],
  }),
  makeCommunityCard({
    key: 'approvals',
    title: 'Waiting on you',
    page: 'grants',
    group: 'grants',
    icon: ListChecks,
    defaultSize: s(1, 1),
    fixed: true,
    pill: 'Approve tier',
    approvable: true,
    sub: 'Board resolution + narrative lock before Submittable upload.',
    sentence: 'One executive sign-off queued for Submittable.',
    source: 'phil_work_items · Grants gate',
    stencil: {
      kind: 'actions',
      useModel: () => {
        const { approvedKeys } = useDemoApproval();
        const isApproved = approvedKeys.has('approvals');
        return {
          total: isApproved ? 0 : 1,
          unit: 'ED sign-off',
          items: isApproved
            ? []
            : [
                {
                  id: 'ca-youth-packet',
                  title: 'CA Youth Packet',
                  detail: 'Christina · $125K',
                },
              ],
          zeroLine: 'No grant packets waiting on sign-off.',
        };
      },
    },
    detailCols: ['Packet', 'Owner', 'Gate'],
    detailRows: [['CA Youth Submittable Packet', 'Christina Alvarez', 'ED Approval']],
  }),
  makeCommunityCard({
    key: 'awards',
    title: 'Awards and obligations',
    page: 'grants',
    group: 'grants',
    icon: Clock,
    defaultSize: s(2, 2),
    presets: [s(2, 1), s(2, 2)],
    pill: '0 overdue',
    pillOk: true,
    sub: 'Active grant windows, spend-down pacing, and reporting milestones.',
    sentence: 'Three active awards totaling $260,000 ($84,400 remaining).',
    source: 'Award agreements + QuickBooks Classes',
    stencil: {
      kind: 'chart',
      useModel: () => ({
        headline: { display: '$260K', unit: '3 active grants' },
        status: { label: '0 overdue', tone: 'ok' as const },
        line: '$84,400 remaining across three active grant windows.',
        plot: {
          variant: 'gantt' as const,
          axis: ['Oct', 'Dec', 'Mar'] as const,
          todayPct: 48,
          lanes: [
            {
              id: 'alameda',
              label: 'Alameda MLF-014',
              sublabel: 'Q4 report Jan 12',
              startPct: 8,
              widthPct: 62,
              amountLabel: '$125K',
              tone: 's1' as const,
            },
            {
              id: 'measure-y',
              label: 'Measure Y Youth',
              sublabel: 'Attendance Jan 30',
              startPct: 16,
              widthPct: 76,
              amountLabel: '$90K',
              tone: 's2' as const,
            },
            {
              id: 'kitchen',
              label: 'Kitchen Equip Fund',
              sublabel: 'Cold storage PO',
              startPct: 4,
              widthPct: 54,
              amountLabel: '$45K',
              tone: 's3' as const,
              warn: true,
            },
          ],
        },
        plotLabel: 'Active grant windows and reporting milestones from October through March.',
        zeroLine: 'No active awards on record.',
      }),
    },
    detailCols: ['Award', 'Window', 'Deliverable', 'Next Report'],
    detailRows: [
      ['Alameda MLF-014', 'Jul 26 - Jun 27', '150 households/wk', 'Jan 12'],
      ['Oakland Measure Y', 'Sep 26 - Aug 27', '64 youth tutoring', 'Jan 30'],
    ],
  }),
  makeCommunityCard({
    key: 'library',
    title: 'Answer Library',
    page: 'grants',
    group: 'grants',
    icon: BookOpen,
    defaultSize: s(2, 1),
    presets: [s(2, 1), s(2, 2)],
    pill: 'Synced',
    pillOk: true,
    sub: 'Reusable mission, board, and outcome answers tied to live numbers.',
    sentence: 'Thirty-eight verified boilerplate blocks synced across drafts.',
    source: 'Organizational Knowledge Hub',
    stencil: {
      kind: 'chart',
      useModel: () => ({
        headline: { display: '38', unit: 'verified blocks' },
        status: { label: 'Synced', tone: 'ok' as const },
        line: 'Mission, board, and outcome answers tied to live numbers.',
        plot: {
          variant: 'meters' as const,
          rows: [
            {
              id: 'gov',
              label: 'Governance & 990 Blocks',
              display: '14 blocks',
              value: 100,
              max: 100,
            },
            {
              id: 'outcomes',
              label: 'Program Outcome Citations',
              display: '24 blocks',
              value: 100,
              max: 100,
            },
          ],
        },
        plotLabel: '38 verified Answer Library blocks synced across Governance and Outcomes.',
        zeroLine: 'No verified blocks saved yet.',
      }),
    },
    detailCols: ['Block', 'Last Refreshed', 'Used In'],
    detailRows: [
      ['Center History & Governance', 'Nov 2026', '5 applications'],
      ['After-School Literacy Model', 'Nov 2026', '3 applications'],
    ],
  }),
];

const GRANTS_META = COMMUNITY_ROOM_TABS[2];

export const GRANTS_ROOM_SPEC: CommunityRoomSpec = {
  ...GRANTS_META,
  title: 'Grants',
  subtitle: 'Every grant you are working, from first NOFO read to post-award obligations.',
  freshnessLabel: 'Submittable & Drive synced',
  brief: (
    <>
      CA Youth &amp; Family Center is due in <b>14 days</b>, with <b>4 of 4 cited sections</b>{' '}
      drafted and <b>$260K</b> in active post-award compliance.
    </>
  ),
  modules: GRANTS_MODULES,
  registry: cardRegistry('grants', GRANTS_MODULES),
  defaults: ['applications', 'deadlines', 'draft', 'approvals', 'awards', 'library'],
};
