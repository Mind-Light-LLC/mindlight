import React from 'react';
import { CalendarClock, Home, Lock, Receipt, Sparkles, Utensils, Wallet } from 'lucide-react';
import {
  V8Area,
  V8Mini,
  V8Number,
  V8Timeline,
  cardRegistry,
  cardSize as s,
} from '@features/widgets';
import { makeCommunityCard } from './communityCenterCardFactory';
import type { StakeholderWorkspaceProfile } from './stakeholderWorkspacesData';
import type { CommunityRoomSpec } from './workspaceGridTypes';

export function buildBeneficiariesProfile(): StakeholderWorkspaceProfile {
  const mods = [
    makeCommunityCard({
      key: 'bn-pantry',
      title: 'Weekly Food Pantry Pickup',
      page: 'campaigns',
      group: 'programs',
      icon: Utensils,
      defaultSize: s(2, 1),
      presets: [s(2, 1)],
      pill: 'Sat 9:00 AM · Bay A',
      pillOk: true,
      sub: 'Tap your Apple Wallet pass at pickup. Fresh produce + dairy basket reserved.',
      sentence: 'Family basket reserved for Saturday 9:00 AM at Oak Street Bay A.',
      source: 'Oak Street Benefits Pass',
      renderStat: () => <b>Reserved</b>,
      renderChart: () => (
        <V8Timeline
          items={[
            ['Basket Prep', 'bp1', 'report', 2],
            ['Sat 9 AM Bay A', 'bp2', 'app', 5],
            ['Next Wed', 'bp3', 'app', 9],
          ]}
          horizonDays={12}
          axis={['Today', 'Sat 9 AM', 'Next Wed']}
        />
      ),
      detailCols: ['Service', 'Location', 'Status'],
      detailRows: [
        ['Produce & Dairy Basket', 'Oak St. Bay A', 'Reserved · Sat 9 AM'],
        ['Express Check-In', 'Apple Wallet #1042', 'Active'],
      ],
    }),
    makeCommunityCard({
      key: 'bn-utility',
      title: 'Utility Assistance',
      page: 'campaigns',
      group: 'programs',
      icon: Wallet,
      defaultSize: s(1, 1),
      presets: [s(1, 1)],
      pill: 'Approved',
      pillOk: true,
      sub: 'Winter energy credit applied directly. Record stays confidential.',
      sentence: '$280 credit approved today · private to your caseworker.',
      source: 'Confidential Case Record',
      renderStat: () => <V8Number v={280} f="usd" u="approved" />,
      renderChart: () => (
        <V8Mini
          rows={[
            ['Energy credit', 'Applied direct'],
            ['Privacy lock', 'Caseworker only'],
          ]}
        />
      ),
      detailCols: ['Benefit', 'Amount', 'Privacy'],
      detailRows: [['Winter Utility Credit', '$280', 'Caseworker only']],
    }),
    makeCommunityCard({
      key: 'bn-appointments',
      title: 'Upcoming Appointments',
      page: 'campaigns',
      group: 'programs',
      icon: CalendarClock,
      defaultSize: s(2, 1),
      presets: [s(2, 1)],
      pill: '2 scheduled',
      pillOk: true,
      sub: 'Caseworker check-ins and Reading Lab family sessions on your calendar.',
      sentence: 'Next caseworker check-in Wed 2:00 PM · Reading Lab Tue/Thu 3:30 PM.',
      source: 'Oak Street Family Services',
      renderStat: () => <b>Wed 2:00 PM</b>,
      renderChart: () => (
        <V8Timeline
          items={[
            ['Reading Lab', 'ba1', 'report', 2],
            ['Room 1C', 'ba2', 'app', 4],
            ['Sat Pantry', 'ba3', 'app', 7],
          ]}
          horizonDays={10}
          axis={['Today', 'Wed 2 PM', 'Sat']}
        />
      ),
      detailCols: ['Session', 'Time', 'Location'],
      detailRows: [
        ['Caseworker Check-In', 'Wed 2:00 PM', 'Private Room 1C'],
        ['Reading Lab (Mateo & Sofia)', 'Tue/Thu 3:30 PM', 'Room 2B'],
      ],
    }),
    makeCommunityCard({
      key: 'bn-privacy',
      title: 'Household Privacy Lock',
      page: 'campaigns',
      group: 'programs',
      icon: Lock,
      defaultSize: s(1, 1),
      presets: [s(1, 1)],
      pill: 'Confidential',
      pillOk: true,
      sub: 'Household documents and names stay hidden from donors and funders.',
      sentence: 'Strict household RLS enabled · visible only to you and your caseworker.',
      source: 'Mind Light Privacy Policy',
      renderStat: () => <b>Protected</b>,
      renderChart: () => (
        <V8Mini
          rows={[
            ['Donor view', 'Zero PII'],
            ['Pass ID', 'ML-BN-1042-05'],
          ]}
        />
      ),
      detailCols: ['Safeguard', 'Scope', 'State'],
      detailRows: [
        ['Household Names', 'Caseworker only', 'Encrypted'],
        ['Apple Wallet Pass', 'No personal data on face', 'Active'],
      ],
    }),
    makeCommunityCard({
      key: 'bn-family',
      title: 'Family Programs & Services',
      page: 'campaigns',
      group: 'programs',
      icon: Home,
      defaultSize: s(3, 1),
      presets: [s(3, 1)],
      pill: '3 active',
      pillOk: true,
      sub: 'After-School Reading Lab, weekly pantry pickup, and utility assistance.',
      sentence: 'Mateo & Sofia confirmed for Tue/Thu Reading Lab (Room 2B) + Sat pantry.',
      source: 'Oak Street Family Services',
      renderStat: () => <b>3 services active</b>,
      renderChart: () => <V8Area v={[4, 7, 10, 13, 16, 19]} ax={['Sep', 'Dec']} />,
      detailCols: ['Program', 'Schedule', 'Status'],
      detailRows: [
        ['After-School Reading Lab', 'Tue & Thu 3:30 PM · Room 2B', 'Confirmed'],
        ['Family Nutrition & Pantry', 'Sat 9:00 AM · Bay A', 'Wallet Pass'],
        ['Winter Utility Assistance', 'Applied directly', '$280 Approved'],
      ],
    }),
  ];

  const room: CommunityRoomSpec = {
    tabId: 'programs',
    cardPage: 'campaigns',
    tabLabel: 'My Benefits',
    accent: '#0284c7',
    softBg: 'rgba(2, 132, 199, 0.16)',
    title: 'My Benefits & Services',
    subtitle: 'Food pantry pickups, family programs, and private assistance.',
    freshnessLabel: 'Apple Wallet pass active',
    brief: (
      <>
        Your <strong>Saturday 9:00 AM pantry basket</strong> is reserved, and your{' '}
        <strong>$280 utility credit</strong> was approved today.
      </>
    ),
    walkthrough: {
      targetCardKey: 'bn-pantry',
      beat2Kind: 'phil-ask',
      inspectLabel: 'Checking pantry pickup',
      actLabel: 'Confirming services',
      stagedTitle: 'Saturday Pantry Basket + Reading Lab',
      stagedDetail: 'Apple Wallet pass active · case details private to your caseworker.',
      philPrompt: 'What time is my Saturday pantry pickup and Reading Lab?',
      philAnswer:
        'Pantry pickup is Saturday 9:00 AM at Bay A (tap your Apple Wallet pass). Mateo & Sofia are confirmed Tue/Thu at 3:30 PM.',
      philCitations: ['Apple Wallet Pass #1042', 'Reading Lab Roster'],
    },
    registry: cardRegistry('campaigns', mods),
    defaults: mods.map((m) => m.card.key),
    modules: mods,
  };

  return {
    orgName: 'Oak Street · Services',
    orgLocation: 'Community Member View',
    railItems: [
      { id: 'benefits', label: 'My Benefits', accent: '#0284c7', icon: Wallet },
      { id: 'pantry', label: 'Food & Pantry', accent: '#059669', badge: 1, icon: Utensils },
      { id: 'family', label: 'Family Services', accent: '#ea580c', icon: Home },
      { id: 'appointments', label: 'Appointments', accent: '#7c3aed', icon: CalendarClock },
    ],
    moreItems: [
      { id: 'providers', label: 'Benefits Providers', accent: '#0d9488', icon: Sparkles },
      { id: 'documents', label: 'My Documents', accent: '#db2777', icon: Receipt },
    ],
    memoryTitle: 'Memory and files · My Benefits & Services',
    memoryRows: [
      ['Apple_Wallet_Pass_1042.pkpass', 'Active · Sat 9:00 AM Bay A'],
      ['Utility_Assistance_280.pdf', 'Approved · $280 credit applied'],
      ['Reading_Lab_Enrollment.pdf', 'Mateo & Sofia · Tue/Thu 3:30 PM'],
      ['Case_Privacy_Lock', 'Confidential · caseworker only'],
    ],
    rooms: [room, room, room, room],
  };
}
