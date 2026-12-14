import React from 'react';
import {
  Briefcase,
  Calendar,
  FileCheck2,
  HeartHandshake,
  LayoutDashboard,
  Receipt,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  V8Area,
  V8Donut,
  V8Mini,
  V8Number,
  V8TitleStat,
  V8WeekBars,
  cardRegistry,
  cardSize as s,
} from '@features/widgets';
import { makeCommunityCard } from './communityCenterCardFactory';
import type { StakeholderWorkspaceProfile } from './stakeholderWorkspacesData';
import type { CommunityRoomSpec } from './workspaceGridTypes';

export function buildCorporateProfile(): StakeholderWorkspaceProfile {
  const mods = [
    makeCommunityCard({
      key: 'corp-match-pool',
      title: 'Employee Matching Pool',
      page: 'events',
      group: 'money-totals',
      icon: Briefcase,
      defaultSize: s(2, 2),
      presets: [s(2, 2)],
      pill: '0% match fee',
      pillOk: true,
      sub: '$34,500 deployed of $50,000 Q4 match budget across 6 AB 488 verified nonprofits.',
      sentence: '$34,500 deployed of $50,000 Q4 match budget · $15,500 remaining.',
      source: 'Corporate CSR Policy · 2026',
      renderStat: () => <V8Number v={34500} f="usd" u="matched YTD" />,
      renderChart: () => (
        <V8Donut
          rings={[
            { label: 'Deployed 1:1 Matches', pct: 69, valueLabel: '$34.5K' },
            { label: 'Available Q4 Pool', pct: 31, valueLabel: '$15.5K' },
          ]}
          pace={0.75}
        />
      ),
      detailCols: ['Partner Org', 'Standing', 'Matched'],
      detailRows: [
        ['Oak Street Community Center', 'CA AB 488 Current', '$12,500'],
        ['East Bay Youth Literacy', 'CA AB 488 Current', '$11,000'],
        ['Bay Area Food Recovery', 'CA AB 488 Current', '$11,000'],
      ],
    }),
    makeCommunityCard({
      key: 'corp-shifts',
      title: 'Team Volunteer Shifts',
      page: 'events',
      group: 'programs',
      icon: Calendar,
      defaultSize: s(2, 1),
      presets: [s(2, 1)],
      pill: '15 held Sat',
      pillOk: true,
      sub: 'Direct shift holds synced with Oak Street coordinators.',
      sentence: '184 verified employee hours this quarter · 15 spots held Saturday.',
      source: 'Partner Shift Ledger',
      renderStat: () => <V8Number v={184} f="int" u="verified hrs" />,
      renderChart: () => (
        <V8WeekBars
          days={[
            ['M', 0.2, false],
            ['T', 0.55, false],
            ['W', 0.3, false],
            ['T', 0.45, false],
            ['F', 0.25, false],
            ['S', 1.0, true],
            ['S', 0.2, false],
          ]}
        />
      ),
      detailCols: ['Shift', 'Date', 'Roster'],
      detailRows: [
        ['Oak Street Pantry', 'Sat 9:00 AM', '15 / 15 held'],
        ['Reading Lab Mentors', 'Tue 3:30 PM', '8 / 10 held'],
      ],
    }),
    makeCommunityCard({
      key: 'corp-partner-impact',
      title: 'Oak Street Partner Impact',
      page: 'events',
      group: 'donor-detail',
      icon: HeartHandshake,
      defaultSize: s(2, 1),
      presets: [s(2, 1)],
      pill: '$12.5K matched',
      pillOk: true,
      sub: 'Live verified outcomes from your top Bay Area partner (EIN 95-4812044).',
      sentence: '$12,500 corporate match supporting 142 weekly pantry households and 64 students.',
      source: 'Oak Street Verified Distribution Log',
      renderStat: () => <V8Number v={12500} f="usd" u="to Oak Street" />,
      renderChart: () => <V8Area v={[6.2, 7.8, 9.1, 10.4, 11.6, 12.5]} ax={['Jul', 'Dec']} />,
      detailCols: ['Program', 'Match Funded', 'Outcome'],
      detailRows: [
        ['Oak St. Food Pantry', '$7,500', '142 households/wk'],
        ['After-School Reading Lab', '$5,000', '64 students'],
      ],
    }),
    makeCommunityCard({
      key: 'corp-receipts',
      title: '501(c)(3) Receipts',
      page: 'events',
      group: 'donor-detail',
      icon: Receipt,
      defaultSize: s(1, 1),
      presets: [s(1, 1)],
      pill: '100% indexed',
      pillOk: true,
      sub: 'Consolidated IRS receipts ready for Q4 accounting close.',
      sentence: '6 of 6 recipient 501(c)(3) acknowledgments archived.',
      source: 'FY2026 Q4 CSR Vault',
      renderStat: () => <b>6 / 6</b>,
      renderChart: () => (
        <V8Mini
          rows={[
            ['IRS Letters', '6 / 6 archived'],
            ['ESG Export', 'Ready for close'],
          ]}
        />
      ),
      detailCols: ['Document', 'Period', 'Status'],
      detailRows: [
        ['Oak Street 501(c)(3) Receipt', 'FY2026 Q4', 'Verified'],
        ['Consolidated CSR Export', 'FY2026 Q4', 'Ready'],
      ],
    }),
    makeCommunityCard({
      key: 'corp-compliance',
      title: 'AB 488 & CSR Sign-Offs',
      page: 'events',
      group: 'grants',
      icon: ShieldCheck,
      defaultSize: s(2, 1),
      presets: [s(2, 1)],
      pill: '1 match staged',
      approvable: true,
      sub: 'Automated California AB 488 & IRS Pub 78 verification before any match releases.',
      sentence: '6 of 6 recipient nonprofits in good standing · $2,500 Oak Street match staged.',
      source: 'CA Registry + IRS Pub 78',
      renderStat: () => <V8Number v={6} f="int" u="verified partners" />,
      renderChart: () => (
        <V8Mini
          rows={[
            ['CA AB 488 + IRS Pub 78', '6 / 6 pass today'],
            ['Oak Street $2.5K Match', 'Staged for sign-off'],
            ['Platform fee', '0% ($0 cut)'],
          ]}
        />
      ),
      detailCols: ['Check', 'Partner', 'Result'],
      detailRows: [
        ['CA AB 488 Registry', 'Oak Street Community Center', 'Current'],
        ['1:1 Team Match ($2,500)', 'Marcus Vance', 'Ready to approve'],
        ['Consolidated CSR Receipts', 'FY2026 Q4', '100% indexed'],
      ],
    }),
    makeCommunityCard({
      key: 'corp-phil',
      title: 'Phil CSR Copilot',
      page: 'events',
      group: 'grants',
      icon: Sparkles,
      defaultSize: s(1, 1),
      presets: [s(1, 1)],
      pill: 'Auto-vetted',
      pillOk: true,
      sub: 'Phil checks 501(c)(3) standing and prepares 1:1 match approvals automatically.',
      sentence: 'Phil vetted 6 partners and staged 1 team match for sign-off.',
      source: 'Phil CSR Oversight · Cited',
      renderStat: () => <V8TitleStat unit="staged by Phil">1 match</V8TitleStat>,
      renderChart: () => (
        <V8Mini
          rows={[
            ['AB 488 checks', '6 / 6 pass'],
            ['Receipts', 'Auto-filed'],
          ]}
        />
      ),
      detailCols: ['Phil Action', 'Partner', 'State'],
      detailRows: [
        ['501(c)(3) & AB 488 Check', '6 Bay Area Partners', 'All verified'],
        ['$2,500 Match Packet', 'Oak Street Center', 'Ready for sign-off'],
      ],
    }),
  ];

  const room: CommunityRoomSpec = {
    tabId: 'home',
    cardPage: 'home',
    tabLabel: 'Home',
    accent: '#ea580c',
    softBg: 'rgba(234, 88, 12, 0.16)',
    title: 'Home',
    subtitle: 'Employee matching grants, team volunteer shifts, and AB 488 verification.',
    freshnessLabel: 'CA Registry + Partner shifts live',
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
          Morning, Marcus.
        </span>
        <strong>$34,500</strong> matched across 6 verified nonprofits with{' '}
        <strong>184 verified volunteer hours</strong>.
      </>
    ),
    walkthrough: {
      targetCardKey: 'corp-compliance',
      beat2Kind: 'approve',
      inspectLabel: 'Checking AB 488 standing',
      actLabel: 'Approving $2,500 team match',
      stagedTitle: 'Oak Street $2,500 1:1 Volunteer Match',
      stagedDetail: 'CA AB 488 and IRS Pub 78 verified · 0% platform cut.',
      philPrompt: 'Are all 6 Q4 partner nonprofits current on California AB 488?',
      philAnswer:
        'Yes, all 6 recipient 501(c)(3) organizations passed today’s California AB 488 and IRS Pub 78 good-standing checks.',
      philCitations: ['CA AB 488 Registry', 'CSR Policy #2026-Q4'],
    },
    registry: cardRegistry('events', mods),
    defaults: [
      'corp-shifts',
      'corp-match-pool',
      'corp-receipts',
      'corp-phil',
      'corp-partner-impact',
      'corp-compliance',
    ],
    modules: mods,
  };

  return {
    orgName: 'Acme Cloud · CSR Impact',
    orgLocation: 'Corporate Impact · San Francisco, CA',
    railItems: [
      { id: 'home', label: 'Home', accent: '#ea580c', icon: LayoutDashboard },
      {
        id: 'matching',
        label: 'Matching Grants',
        accent: '#059669',
        badge: 1,
        icon: HeartHandshake,
      },
      { id: 'volunteers', label: 'Team Shifts', accent: '#0284c7', icon: Users },
      { id: 'ab488', label: 'AB 488 Standing', accent: '#0d9488', icon: ShieldCheck },
    ],
    moreItems: [
      { id: 'csr-receipts', label: 'Impact Receipts', accent: '#7c3aed', icon: FileCheck2 },
      { id: 'csr-policy', label: 'Matching Rules', accent: '#d97706', icon: Briefcase },
    ],
    memoryTitle: 'Memory and files · Corporate CSR',
    memoryRows: [
      ['CA_AB488_Vetting_Log.pdf', '6 / 6 recipient nonprofits current'],
      ['Q4_Employee_Match_Pool.xlsx', '$34,500 matched · $15,500 remaining'],
      ['Oak_Street_Team_Roster.csv', '15 spots held Sat 9:00 AM · 184 hrs YTD'],
      ['Consolidated_501c3_Receipts.zip', '6 / 6 receipts verified for close'],
    ],
    rooms: [room, room, room, room],
  };
}
