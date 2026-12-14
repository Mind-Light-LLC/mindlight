import React from 'react';
import { CalendarCheck, CalendarClock, Heart, Receipt, Sparkles, Wallet } from 'lucide-react';
import {
  V8Area,
  V8Donut,
  V8Mini,
  V8Number,
  V8WeekBars,
  cardRegistry,
  cardSize as s,
} from '@features/widgets';
import { makeCommunityCard } from './communityCenterCardFactory';
import type { StakeholderWorkspaceProfile } from './stakeholderWorkspacesData';
import type { CommunityRoomSpec } from './workspaceGridTypes';

export function buildDonorsVolunteersProfile(): StakeholderWorkspaceProfile {
  const mods = [
    makeCommunityCard({
      key: 'dv-giving',
      title: 'My Giving & Tax Receipts',
      page: 'donors',
      group: 'donor-detail',
      icon: Receipt,
      defaultSize: s(2, 1),
      presets: [s(2, 1)],
      pill: '501(c)(3) Ready',
      pillOk: true,
      sub: 'Instant IRS tax acknowledgments and 1:1 Acme Cloud employer matching.',
      sentence: '$5,000 given in 2026 · $5,000 employer match logged.',
      source: 'Gift #4821 · EIN 95-4812044',
      renderStat: () => <V8Number v={5000} f="usd" u="2026 giving" />,
      renderChart: () => (
        <V8Donut
          rings={[
            { label: 'Personal Gift #4821', pct: 50, valueLabel: '$5,000' },
            { label: 'Acme Cloud 1:1 Match', pct: 50, valueLabel: '$5,000' },
          ]}
        />
      ),
      detailCols: ['Contribution', 'Amount', 'Status'],
      detailRows: [
        ['May Gift #4821 (Food Pantry)', '$5,000', 'Receipt sent to CPA'],
        ['Acme Cloud Matching Pledge', '$5,000', 'Verified · Pending payout'],
      ],
    }),
    makeCommunityCard({
      key: 'dv-shifts',
      title: 'Volunteer Shifts',
      page: 'donors',
      group: 'programs',
      icon: CalendarCheck,
      defaultSize: s(1, 1),
      presets: [s(1, 1)],
      pill: 'Sat 8:30 AM',
      pillOk: true,
      sub: 'Oak & 14th Route · Bay B family packing.',
      sentence: '2 family sorting spots confirmed · 80 boxes packed.',
      source: 'Apple Wallet Shift Pass',
      renderStat: () => <b>2 spots</b>,
      renderChart: () => (
        <V8Mini
          rows={[
            ['Bay B Sorting', 'Sat 8:30 AM'],
            ['Senior Route', '80 boxes packed'],
          ]}
        />
      ),
      detailCols: ['Shift', 'Role', 'Status'],
      detailRows: [
        ['Saturday Pantry', 'Route Lead', 'Confirmed'],
        ['Family Sorting', '2 spots', 'Held'],
      ],
    }),
    makeCommunityCard({
      key: 'dv-hours',
      title: 'Verified Volunteer Hours',
      page: 'donors',
      group: 'programs',
      icon: CalendarClock,
      defaultSize: s(2, 1),
      presets: [s(2, 1)],
      pill: 'VTO Verified',
      pillOk: true,
      sub: 'Automatic QR check-in log accepted for employer Volunteer Time Off.',
      sentence: '38 verified hours logged in 2026 across 11 Saturday pantry shifts.',
      source: 'Oak Street Check-In Ledger',
      renderStat: () => <V8Number v={38} f="int" u="verified hrs" />,
      renderChart: () => (
        <V8WeekBars
          days={[
            ['M', 0.1, false],
            ['T', 0.35, false],
            ['W', 0.15, false],
            ['T', 0.45, false],
            ['F', 0.2, false],
            ['S', 1.0, true],
            ['S', 0.25, false],
          ]}
        />
      ),
      detailCols: ['Activity', 'Hours', 'Verification'],
      detailRows: [
        ['Oak St. Food Pantry', '30 hrs', 'QR Wallet Check-In'],
        ['After-School Reading Lab', '8 hrs', 'Coordinator signed'],
      ],
    }),
    makeCommunityCard({
      key: 'dv-wallet',
      title: 'Apple Wallet Pass',
      page: 'donors',
      group: 'programs',
      icon: Wallet,
      defaultSize: s(1, 1),
      presets: [s(1, 1)],
      pill: 'Pass Active',
      pillOk: true,
      sub: '1-tap QR check-in at Bay B with live shift updates.',
      sentence: 'Pass ML-DV-4821-04 active on iPhone.',
      source: 'Apple Wallet .pkpass',
      renderStat: () => <b>Active</b>,
      renderChart: () => (
        <V8Mini
          rows={[
            ['Bay B QR', '1-tap check-in'],
            ['Pass Serial', 'ML-DV-4821-04'],
          ]}
        />
      ),
      detailCols: ['Pass Field', 'Value', 'Sync'],
      detailRows: [
        ['Next Shift', 'Sat 8:30 AM · Bay B', 'Live'],
        ['Pass Serial', 'ML-DV-4821-04', 'Apple Wallet'],
      ],
    }),
    makeCommunityCard({
      key: 'dv-impact',
      title: 'Program Impact Supported',
      page: 'donors',
      group: 'donor-detail',
      icon: Heart,
      defaultSize: s(3, 1),
      presets: [s(3, 1)],
      pill: 'Oak St. Pantry',
      pillOk: true,
      sub: 'Real weekly household totals from the programs you fund and staff.',
      sentence: '142 local households served each week (95% of Q3 goal) · 64 Reading Lab students.',
      source: 'Oak Street Distribution Log',
      renderStat: () => <b>142 households / wk</b>,
      renderChart: () => <V8Area v={[98, 112, 121, 130, 137, 142]} ax={['Jul', 'Dec']} />,
      detailCols: ['Program', 'This Quarter', 'Progress'],
      detailRows: [
        ['Oak St. Food Pantry', '142 households/wk', '95% of goal'],
        ['After-School Reading Lab', '64 students enrolled', 'Active'],
      ],
    }),
  ];

  const room: CommunityRoomSpec = {
    tabId: 'donors',
    cardPage: 'donors',
    tabLabel: 'My Impact',
    accent: '#db2777',
    softBg: 'rgba(219, 39, 119, 0.14)',
    title: 'Supporter & Volunteer Hub',
    subtitle: 'Tax receipts, employer matching gifts, and weekend pantry shifts.',
    freshnessLabel: 'Apple Wallet pass synced',
    brief: (
      <>
        Your <strong>$5,000</strong> gift and <strong>38 volunteer hours</strong> helped Oak Street
        Pantry serve <strong>142 households</strong> this week.
      </>
    ),
    walkthrough: {
      targetCardKey: 'dv-giving',
      beat2Kind: 'phil-ask',
      inspectLabel: 'Checking tax receipt',
      actLabel: 'Logging employer match',
      stagedTitle: '501(c)(3) Receipt & Matching Gift',
      stagedDetail: 'Gift #4821 ($5,000) receipt emailed · $5,000 Acme Cloud match logged.',
      philPrompt: 'Can you resend my May tax receipt and hold 2 Saturday shift spots?',
      philAnswer:
        'Emailed your Gift #4821 receipt ($5,000) and held 2 family sorting spots for Saturday at 8:30 AM.',
      philCitations: ['Gift #4821', 'Oak St. Shift Schedule'],
    },
    registry: cardRegistry('donors', mods),
    defaults: mods.map((m) => m.card.key),
    modules: mods,
  };

  return {
    orgName: 'Oak Street · Supporters',
    orgLocation: 'Donor & Volunteer View',
    railItems: [
      { id: 'impact', label: 'My Impact', accent: '#db2777', icon: Heart },
      { id: 'giving', label: 'Giving & Receipts', accent: '#059669', icon: Receipt },
      { id: 'shifts', label: 'Volunteer Shifts', accent: '#0284c7', badge: 2, icon: CalendarCheck },
      { id: 'matching', label: 'Matching Gifts', accent: '#d97706', icon: Sparkles },
    ],
    moreItems: [
      { id: 'archive', label: 'Tax Archive', accent: '#7c3aed', icon: Receipt },
      { id: 'routes', label: 'Route Sheets', accent: '#0d9488', icon: CalendarClock },
    ],
    memoryTitle: 'Memory and files · Supporter & Volunteer',
    memoryRows: [
      ['2026_Tax_Receipt_Gift_4821.pdf', '$5,000 · 501(c)(3) EIN 95-4812044'],
      ['Acme_Cloud_Match_Pledge.pdf', '$5,000 1:1 match logged'],
      ['Oak_14th_Route_Sheet.pdf', 'Sat 8:30 AM · 80 senior boxes'],
    ],
    rooms: [room, room, room, room],
  };
}
