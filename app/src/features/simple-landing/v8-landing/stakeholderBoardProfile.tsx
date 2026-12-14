import React from 'react';
import {
  FileCheck2,
  Landmark,
  LayoutDashboard,
  PieChart,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  V8Area,
  V8Bars,
  V8Battery,
  V8Donut,
  V8Mini,
  V8Number,
  V8TitleStat,
  cardRegistry,
  cardSize as s,
} from '@features/widgets';
import { makeCommunityCard } from './communityCenterCardFactory';
import type { StakeholderWorkspaceProfile } from './stakeholderWorkspacesData';
import type { CommunityRoomSpec } from './workspaceGridTypes';

export function buildBoardProfile(): StakeholderWorkspaceProfile {
  const mods = [
    makeCommunityCard({
      key: 'board-cash',
      title: 'Operating Cash & Runway',
      page: 'home',
      group: 'money-totals',
      icon: Landmark,
      defaultSize: s(2, 1),
      presets: [s(2, 1)],
      pill: '6.4 mo runway',
      pillOk: true,
      sub: '$34.1K avg monthly burn · $84.4K restricted pools held separately in QuickBooks.',
      sentence: '$218,400 unrestricted operating cash · $84,400 restricted across 3 grants.',
      source: 'Plaid Operating #401 + QuickBooks Class 01-03',
      renderStat: () => <V8Number v={218400} f="usd" u="unrestricted" />,
      renderChart: () => <V8Battery months={6.4} exact label="6.4 months unrestricted runway" />,
      detailCols: ['Pool', 'Status', 'Balance'],
      detailRows: [
        ['Unrestricted Operating', 'General ops', '$218,400'],
        ['Alameda Nutrition MLF-014', 'Restricted §3', '$18,400'],
        ['Measure Y Youth Reading Lab', 'Restricted', '$41,000'],
        ['Kitchen & Cold-Storage Fund', 'Restricted', '$25,000'],
      ],
    }),
    makeCommunityCard({
      key: 'board-ratio',
      title: 'Functional Expense Ratio',
      page: 'home',
      group: 'money-totals',
      icon: ShieldCheck,
      defaultSize: s(1, 1),
      presets: [s(1, 1)],
      pill: 'Form 990 Part IX',
      pillOk: true,
      sub: 'Indexed from signed FY25 Form 990 (below 12% Clause §3 cap).',
      sentence: '88.8% direct programs · 11.2% management & general.',
      source: 'FY2025_Form_990_Signed.pdf',
      renderStat: () => <b>88.8%</b>,
      renderChart: () => (
        <V8Mini
          rows={[
            ['Direct Programs', '88.8%'],
            ['Admin & General', '11.2%'],
          ]}
        />
      ),
      detailCols: ['Line', 'Ratio', 'Status'],
      detailRows: [
        ['Direct Programs', '88.8%', 'Verified'],
        ['Management & General', '11.2%', 'Below 12% cap'],
      ],
    }),
    makeCommunityCard({
      key: 'board-restricted',
      title: 'Restricted Grant Pools',
      page: 'home',
      group: 'money-totals',
      icon: PieChart,
      defaultSize: s(2, 2),
      presets: [s(2, 2)],
      pill: '100% compliant',
      pillOk: true,
      sub: 'Spend-down pace against funder clauses across all 3 active awards ($260K total).',
      sentence: '$84,400 remaining across Alameda MLF-014, Measure Y Youth, and Kitchen Fund.',
      source: 'QuickBooks Restricted Classes 01-03',
      renderStat: () => <V8Number v={84400} f="usd" u="remaining" />,
      renderChart: () => (
        <V8Donut
          rings={[
            { label: 'Alameda MLF-014', pct: 85, valueLabel: '$18.4K left' },
            { label: 'Measure Y Youth', pct: 54, valueLabel: '$41.0K left' },
            { label: 'Kitchen Fund', pct: 44, valueLabel: '$25.0K left' },
          ]}
        />
      ),
      detailCols: ['Award', 'Total', 'Remaining'],
      detailRows: [
        ['Alameda Nutrition MLF-014', '$125,000', '$18,400'],
        ['Measure Y Youth Reading Lab', '$90,000', '$41,000'],
        ['Kitchen & Cold-Storage Fund', '$45,000', '$25,000'],
      ],
    }),
    makeCommunityCard({
      key: 'board-packet',
      title: 'Waiting on Board',
      page: 'home',
      group: 'grants',
      icon: FileCheck2,
      defaultSize: s(1, 1),
      presets: [s(1, 1)],
      pill: '1 packet staged',
      approvable: true,
      sub: 'Q4 Finance Committee Packet grounded in Plaid and FY25 990.',
      sentence: 'Q4 Finance Committee Packet ready for David Park sign-off.',
      source: 'Q4_Board_Finance_Packet.pdf',
      renderStat: () => <b>1 memo</b>,
      renderChart: () => (
        <V8Mini
          rows={[
            ['Q4 Cash Memo', 'Ready for vote'],
            ['CA AB 488', 'Current'],
            ['Reviewer', 'David Park'],
          ]}
        />
      ),
      detailCols: ['Item', 'Owner', 'State'],
      detailRows: [
        ['Q4 Finance Committee Packet', 'David Park', 'Ready for sign-off'],
        ['CA AB 488 & RRF-1 Filing', 'Christina Alvarez', 'Current'],
      ],
    }),
    makeCommunityCard({
      key: 'board-audit',
      title: 'Immutable Audit Trail',
      page: 'home',
      group: 'grants',
      icon: Users,
      defaultSize: s(2, 1),
      presets: [s(2, 1)],
      pill: 'CA AB 488 Current',
      pillOk: true,
      sub: 'Append-only RLS log of every bill approval, grant drawdown, and board resolution.',
      sentence: '1,285 verified audit events · 0 disallowed charges across 3 active grants.',
      source: 'audit_logs RLS + CA AG Registry',
      renderStat: () => <V8Number v={1285} f="int" u="verified events" />,
      renderChart: () => <V8Area v={[164, 198, 212, 226, 241, 244]} ax={['Jul', 'Dec']} />,
      detailCols: ['Governance Item', 'Owner', 'State'],
      detailRows: [
        ['FY25 Form 990 & RRF-1', 'David Park', 'Current'],
        ['East Bay Produce #4812 ($1,840)', 'Christina Alvarez', 'Coded to MLF-014 §3'],
        ['Alameda MLF-014 Clause §3', 'Phil Audit', '0 exceptions'],
      ],
    }),
    makeCommunityCard({
      key: 'board-phil',
      title: 'Phil Board Brief',
      page: 'home',
      group: 'grants',
      icon: Sparkles,
      defaultSize: s(2, 1),
      presets: [s(2, 1)],
      pill: 'Cited to 990 + Plaid',
      pillOk: true,
      sub: 'Phil reconciles monthly financials and drafts cited committee packets ahead of each vote.',
      sentence: 'Phil flagged 0 covenant exceptions and staged the Q4 cash memo.',
      source: 'Phil Fiduciary Oversight',
      renderStat: () => <V8TitleStat unit="exceptions found by Phil">0</V8TitleStat>,
      renderChart: () => (
        <V8Bars
          ax
          d={{
            cols: [
              [6, 1],
              [7, 1],
              [8, 0],
              [7, 1],
              [9, 0],
            ],
            slots: 5,
            ax: ['Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
          }}
        />
      ),
      detailCols: ['Phil Check', 'Source', 'Outcome'],
      detailRows: [
        ['Restricted Pool Tie-Out', 'QuickBooks + Plaid', '0 variances'],
        ['Q4 Committee Packet', 'FY25 Form 990 + Ledger', 'Ready for vote'],
      ],
    }),
  ];

  const room: CommunityRoomSpec = {
    tabId: 'home',
    cardPage: 'home',
    tabLabel: 'Home',
    accent: '#b4820a',
    softBg: 'rgba(180, 130, 10, 0.14)',
    title: 'Home',
    subtitle: 'Fiduciary runway, restricted pools, and 990 standing.',
    freshnessLabel: 'Plaid + Form 990 synced',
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
          Morning, David.
        </span>
        <strong>6.4 months</strong> unrestricted runway ($218,400) with{' '}
        <strong>$84,400 restricted</strong> and <strong>0 disallowed charges</strong>.
      </>
    ),
    walkthrough: {
      targetCardKey: 'board-packet',
      beat2Kind: 'approve',
      inspectLabel: 'Reviewing board packet',
      actLabel: 'Approving Q4 memo',
      stagedTitle: 'Q4 Finance Committee Packet',
      stagedDetail: 'Grounded in Plaid ($218,400), QuickBooks Class 01-03, and FY25 Form 990.',
      philPrompt: 'Send me the 1-line admin ratio from Form 990 Part IX.',
      philAnswer:
        'FY25 management & general was 11.2% of total functional expenses, with 88.8% in direct programs.',
      philCitations: ['FY25 Form 990 Part IX', 'Plaid Operating #401'],
    },
    registry: cardRegistry('home', mods),
    defaults: [
      'board-cash',
      'board-ratio',
      'board-packet',
      'board-restricted',
      'board-phil',
      'board-audit',
    ],
    modules: mods,
  };

  return {
    orgName: 'Oak Street · Board',
    orgLocation: 'Fiduciary View · Oakland, CA',
    railItems: [
      { id: 'home', label: 'Home', accent: '#b4820a', icon: LayoutDashboard },
      { id: 'cash', label: 'Cash & Runway', accent: '#059669', icon: Landmark },
      { id: 'audit', label: '990 & Audit', accent: '#7c3aed', badge: 1, icon: ShieldCheck },
      { id: 'committees', label: 'Committees', accent: '#d97706', icon: Users },
    ],
    moreItems: [
      { id: 'resolutions', label: 'Resolutions', accent: '#2563eb', icon: FileCheck2 },
      { id: 'fiduciary', label: 'Fiduciary Log', accent: '#0d9488', icon: ShieldCheck },
    ],
    memoryTitle: 'Memory and files · Board Governance',
    memoryRows: [
      ['FY2025_Form_990_Signed.pdf', 'Indexed · 88.8% program / 11.2% admin'],
      ['Q4_Board_Finance_Packet.pdf', 'Ready for Finance Committee'],
      ['Plaid_Operating_Runway', '$218,400 unrestricted · 6.4 mo runway'],
      ['CA_AB488_Standing.pdf', 'Current · EIN 95-4812044'],
    ],
    rooms: [room, room, room, room],
  };
}
