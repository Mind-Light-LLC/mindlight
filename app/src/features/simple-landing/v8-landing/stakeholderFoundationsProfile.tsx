import React from 'react';
import {
  Award,
  Briefcase,
  Building2,
  FileCheck2,
  FileSearch,
  LayoutGrid,
  PieChart,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { cardRegistry, cardSize as s } from '@features/widgets';
import { makeCommunityCard } from './communityCenterCardFactory';
import type { StakeholderWorkspaceProfile } from './stakeholderWorkspacesData';
import type { CommunityRoomSpec } from './workspaceGridTypes';

export function buildFoundationsProfile(): StakeholderWorkspaceProfile {
  const mods = [
    makeCommunityCard({
      key: 'fnd-award',
      title: 'Alameda Nutrition MLF-014',
      page: 'grants',
      group: 'grants',
      icon: Briefcase,
      defaultSize: s(2, 2),
      presets: [s(2, 2)],
      pill: '85% drawn',
      pillOk: true,
      sub: '$125,000 award · $106,600 verified direct meals spend · 0 disallowed charges.',
      sentence: '142 households/wk served (95% of Q3 target) · $18,400 remaining.',
      source: 'Oak Street Record · Clause §3',
      stencil: {
        kind: 'chart',
        useModel: () => ({
          headline: { display: '$125K', unit: 'award' },
          status: { label: '85% drawn', tone: 'ok' as const },
          line: '$106.6K verified direct meals · 0 disallowed.',
          plot: {
            variant: 'donut' as const,
            rings: [
              { id: 'pantry', label: 'Weekly Pantry', display: '142 / 150 wk', pct: 95 },
              { id: 'drawdown', label: 'Meals Drawdown', display: '$106.6K / $125K', pct: 85 },
            ],
          },
          plotLabel: 'Weekly pantry target at 95% and meals drawdown at 85%.',
          zeroLine: 'No active drawdown metrics.',
        }),
      },
      detailCols: ['Deliverable', 'Actual', 'Citation'],
      detailRows: [
        ['Weekly Pantry Households', '142 / 150 wk', 'Weekly_Pantry_SignIn.xlsx'],
        ['Verified Drawdown', '$106,600 ($18.4K left)', 'QuickBooks Class 02'],
        ['Q4 Interim Report', 'Due Jan 12', 'Submittable Portal'],
      ],
    }),
    makeCommunityCard({
      key: 'fnd-standing',
      title: 'Grantee Standing',
      page: 'grants',
      group: 'grants',
      icon: FileCheck2,
      defaultSize: s(1, 1),
      presets: [s(1, 1)],
      pill: '501(c)(3) Active',
      pillOk: true,
      sub: 'Live IRS Pub 78, FY25 Form 990, and CA AB 488 verification.',
      sentence: 'EIN 95-4812044 · CA AB 488 Current · 88.8% program ratio.',
      source: 'IRS Pub 78 + CA AG Registry',
      stencil: {
        kind: 'figure',
        useModel: () => ({
          value: { display: 'Verified', unit: 'EIN 95-4812044' },
          status: { label: '501(c)(3) Active', tone: 'ok' as const },
          line: 'IRS Pub 78 & CA AB 488 current.',
        }),
      },
      detailCols: ['Check', 'Status', 'Verified'],
      detailRows: [
        ['IRS 501(c)(3) · EIN 95-4812044', 'Active', 'Today'],
        ['CA AB 488 Registry', 'Current', 'Today'],
      ],
    }),
    makeCommunityCard({
      key: 'fnd-portfolio',
      title: 'Oak Street Active Awards',
      page: 'grants',
      group: 'grants',
      icon: PieChart,
      defaultSize: s(2, 1),
      presets: [s(2, 1)],
      pill: '3 active awards',
      pillOk: true,
      sub: 'Combined $260,000 committed across Nutrition, Reading Lab, and Cold Storage.',
      sentence: '$260,000 committed · $84,400 remaining across 3 compliant pools.',
      source: 'Foundation Portfolio Ledger',
      stencil: {
        kind: 'chart',
        useModel: () => ({
          headline: { display: '$260K', unit: '3 active awards' },
          status: { label: '0 overdue', tone: 'ok' as const },
          line: '$84.4K remaining across three compliant pools.',
          plot: {
            variant: 'meters' as const,
            rows: [
              {
                id: 'alameda',
                label: 'Alameda MLF-014',
                display: '$18.4K left',
                value: 85,
                max: 100,
              },
              {
                id: 'measure-y',
                label: 'Measure Y Youth',
                display: '$41.0K left',
                value: 54,
                max: 100,
              },
              {
                id: 'kitchen',
                label: 'Kitchen Cold Storage',
                display: '$25.0K left',
                value: 44,
                max: 100,
              },
            ],
          },
          plotLabel: 'Remaining balances across three active Oak Street awards.',
          zeroLine: 'No active awards committed.',
        }),
      },
      detailCols: ['Grant', 'Award', 'Remaining'],
      detailRows: [
        ['Alameda Nutrition MLF-014', '$125,000', '$18,400'],
        ['Measure Y Youth Reading Lab', '$90,000', '$41,000'],
        ['Kitchen & Cold-Storage Fund', '$45,000', '$25,000'],
      ],
    }),
    makeCommunityCard({
      key: 'fnd-tranche',
      title: 'Renewal & Tranche',
      page: 'grants',
      group: 'grants',
      icon: FileSearch,
      defaultSize: s(1, 1),
      presets: [s(1, 1)],
      pill: '19 citations',
      approvable: true,
      sub: 'Q3 Impact Packet signed by Christina Alvarez (ED).',
      sentence: 'Q3 Impact Packet ready for program officer sign-off.',
      source: 'Oak_Street_Q3_Impact.pdf',
      stencil: {
        kind: 'actions',
        useModel: () => ({
          total: 1,
          unit: 'packet ready',
          items: [
            { id: 'q3-impact', title: 'Q3 Impact Packet', detail: '19 citations · 11.2% cap' },
          ],
          zeroLine: 'No tranches waiting on sign-off.',
        }),
      },
      detailCols: ['Check', 'Result', 'Source'],
      detailRows: [
        ['Q3 Pantry Outcomes', '142 households/wk', 'Weekly_Pantry_SignIn.xlsx'],
        ['Reading Lab Outcomes', '64 students enrolled', 'Attendance Ledger'],
      ],
    }),
    makeCommunityCard({
      key: 'fnd-packets',
      title: 'Verified Citation Trail',
      page: 'grants',
      group: 'grants',
      icon: Award,
      defaultSize: s(2, 1),
      presets: [s(2, 1)],
      pill: '0 disallowed',
      pillOk: true,
      sub: 'Every metric traces to bank lines, intake logs, and signed ED approvals.',
      sentence: '142 households/wk and 64 Reading Lab students verified with 19 citations.',
      source: 'Signed by Christina Alvarez (ED)',
      stencil: {
        kind: 'chart',
        useModel: () => ({
          headline: { display: '142', unit: 'households / wk' },
          status: { label: '0 disallowed', tone: 'ok' as const },
          line: 'Verified with 19 source citations from Oak Street records.',
          plot: {
            variant: 'area' as const,
            points: [118, 124, 131, 136, 139, 142],
            axis: ['Jul', 'Oct', 'Dec'],
          },
          plotLabel: 'Verified weekly households rising from 118 to 142.',
          zeroLine: 'No verified outcome metrics yet.',
        }),
      },
      detailCols: ['Grantee Report', 'Award', 'Status'],
      detailRows: [
        ['Oak Street Q3 Nutrition Impact', '$125,000', 'Verified · 19 citations'],
        ['Measure Y Youth Reading Lab', '$90,000', 'Active · 64 students'],
        ['Kitchen & Cold-Storage Fund', '$45,000', 'Compliant'],
      ],
    }),
    makeCommunityCard({
      key: 'fnd-phil',
      title: 'Phil Grant Analyst',
      page: 'grants',
      group: 'grants',
      icon: Sparkles,
      defaultSize: s(2, 1),
      presets: [s(2, 1)],
      pill: '12 grantees checked',
      pillOk: true,
      sub: 'Continuous covenant, Form 990, and drawdown checks prepared by Phil.',
      sentence: 'Phil verified 19 invoice citations and 12 CA AB 488 renewals this week.',
      source: 'Phil Grant Oversight · Cited',
      stencil: {
        kind: 'chart',
        useModel: () => ({
          headline: { display: '19', unit: 'checks verified' },
          status: { label: '12 grantees', tone: 'ok' as const },
          line: 'Continuous covenant, Form 990, and drawdown checks.',
          plot: {
            variant: 'bars' as const,
            columns: [
              { label: 'Mon', values: [3, 1] },
              { label: 'Tue', values: [5, 2] },
              { label: 'Wed', values: [4, 2] },
              { label: 'Thu', values: [6, 1] },
              { label: 'Fri', values: [5, 2] },
            ],
            slots: 5,
            series: ['Covenants', 'Registry'],
          },
          plotLabel: 'Daily Phil grant covenant and registry checks Monday through Friday.',
          zeroLine: 'No analyst checks logged yet.',
        }),
      },
      detailCols: ['Phil Check', 'Grantee', 'Result'],
      detailRows: [
        ['Clause §3 12% Admin Cap', 'Oak Street Center', '11.2% · Pass'],
        ['CA AB 488 Registry Sweep', '12 Bay Area Grantees', '12 / 12 Current'],
      ],
    }),
  ];

  const room: CommunityRoomSpec = {
    tabId: 'home',
    cardPage: 'home',
    tabLabel: 'Home',
    accent: '#7c3aed',
    softBg: 'rgba(124, 58, 237, 0.14)',
    title: 'Home',
    subtitle: 'Verified grantee milestones, drawdowns, and live compliance.',
    freshnessLabel: 'Grantee records synced',
    brief: (
      <>
        <span
          style={{
            display: 'block',
            fontFamily: "'Fraunces', Georgia, serif",
            fontSize: '1.65rem',
            fontWeight: 500,
            letterSpacing: '-0.02em',
            color: '#161411',
            marginBottom: 4,
          }}
        >
          Morning, Sarah.
        </span>
        <strong>Oak Street Community Center</strong> is at <strong>95% of Q3 target</strong> (142
        households/wk) with <strong>0 disallowed charges</strong>.
      </>
    ),
    walkthrough: {
      targetCardKey: 'fnd-tranche',
      beat2Kind: 'phil-ask',
      inspectLabel: 'Checking grantee milestones',
      actLabel: 'Verifying citations',
      stagedTitle: 'Alameda Nutrition MLF-014 Q3 Packet',
      stagedDetail: '142 households/week verified · $18,400 remaining · 0 disallowed charges.',
      philPrompt: "Are Oak Street's CA AB 488 and FY25 990 current for renewal?",
      philAnswer:
        'Yes. IRS 501(c)(3) and CA AB 488 verified Current today, and FY25 Form 990 is signed at 88.8% direct programs.',
      philCitations: ['CA_AB488_Receipt.pdf', 'FY25_Form_990.pdf'],
    },
    registry: cardRegistry('grants', mods),
    defaults: [
      'fnd-award',
      'fnd-standing',
      'fnd-tranche',
      'fnd-phil',
      'fnd-portfolio',
      'fnd-packets',
    ],
    modules: mods,
  };

  return {
    orgName: 'Bay Area Foundation',
    orgLocation: 'Funder View · 12 Grantees',
    railItems: [
      { id: 'home', label: 'Home', accent: '#7c3aed', icon: LayoutGrid },
      { id: 'portfolio', label: 'Portfolio', accent: '#7c3aed', icon: Briefcase },
      { id: 'grantees', label: 'Grantees', accent: '#2563eb', badge: 2, icon: Building2 },
      { id: 'drawdowns', label: 'Drawdowns', accent: '#059669', icon: PieChart },
      { id: 'compliance', label: 'Compliance', accent: '#0d9488', icon: FileCheck2 },
    ],
    moreItems: [
      { id: 'visits', label: 'Site Visits', accent: '#d97706', icon: Award },
      { id: 'trail', label: 'Citation Trail', accent: '#db2777', icon: ShieldCheck },
    ],
    memoryTitle: 'Memory and files · Bay Area Foundation',
    memoryRows: [
      ['Alameda_MLF_014_Agreement.pdf', 'Clause §3 · 85% drawn · $18.4K left'],
      ['Oak_Street_Q3_Impact.pdf', '142 households/wk · 19 citations'],
      ['IRS_Pub78_501c3_Check', 'Active · EIN 95-4812044'],
      ['Drawdown_Ledger_2026.xlsx', '$260K committed · $84.4K remaining'],
    ],
    rooms: [room, room, room, room],
  };
}
