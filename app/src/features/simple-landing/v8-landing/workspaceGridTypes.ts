import type { ReactNode } from 'react';
import type { CardModule, CardPage, CardRegistry, LayoutSeed } from '@features/widgets';

export type V8RoomTabId =
  'home' | 'financials' | 'grants' | 'donors' | 'programs' | 'events' | 'verification' | 'team';

export type V8Beat2Kind = 'approve' | 'phil-ask' | 'build-card';

export interface CommunityRoomWalkthrough {
  targetCardKey: string;
  beat2Kind: V8Beat2Kind;
  inspectLabel: string;
  actLabel: string;
  stagedTitle?: string;
  stagedDetail?: string;
  philPrompt: string;
  philAnswer: string;
  philCitations: readonly string[];
}

export interface CommunityRoomTabMeta {
  tabId: V8RoomTabId;
  cardPage: CardPage;
  tabLabel: string;
  accent: string;
  softBg: string;
  walkthrough: CommunityRoomWalkthrough;
}

export const COMMUNITY_ROOM_TABS: ReadonlyArray<CommunityRoomTabMeta> = [
  {
    tabId: 'home',
    cardPage: 'home',
    tabLabel: 'Home',
    accent: '#c59b27',
    softBg: 'rgba(197, 155, 39, 0.16)',
    walkthrough: {
      targetCardKey: 'waiting',
      beat2Kind: 'approve',
      inspectLabel: 'Inspecting card',
      actLabel: 'Approving staged draft',
      stagedTitle: 'CA Youth & Family Center ($125K) + East Bay Produce #4812 ($1,840)',
      stagedDetail: 'Grounded in FY25 Form 990 Part IX and Alameda MLF-014 §3.',
      philPrompt: 'What needs my sign-off before Friday?',
      philAnswer:
        'Two items wait on you: CA Youth & Family Center ($125K) narrative and East Bay Produce #4812 ($1,840).',
      philCitations: ['phil_work_items #904', 'Alameda MLF-014 §3'],
    },
  },
  {
    tabId: 'financials',
    cardPage: 'finances',
    tabLabel: 'Finances',
    accent: '#22c55e',
    softBg: 'rgba(34, 197, 94, 0.14)',
    walkthrough: {
      targetCardKey: 'waiting',
      beat2Kind: 'approve',
      inspectLabel: 'Inspecting card',
      actLabel: 'Approving restricted bill',
      stagedTitle: 'East Bay Produce Invoice #4812 ($1,840)',
      stagedDetail: 'Coded to Alameda Nutrition MLF-014 §3 Direct Meals.',
      philPrompt: 'Which restricted pool covers East Bay Produce #4812?',
      philAnswer:
        'Alameda Nutrition MLF-014 (§3 Direct Food Purchases) has $18,400 remaining and covers invoice #4812.',
      philCitations: ['Alameda MLF-014 §3', 'QuickBooks Class 02'],
    },
  },
  {
    tabId: 'grants',
    cardPage: 'grants',
    tabLabel: 'Grants',
    accent: '#9b59b6',
    softBg: 'rgba(155, 89, 182, 0.15)',
    walkthrough: {
      targetCardKey: 'draft',
      beat2Kind: 'approve',
      inspectLabel: 'Inspecting card',
      actLabel: 'Approving grant narrative',
      stagedTitle: 'CA Youth & Family Center ($125K) Application',
      stagedDetail: '4 of 4 NOFO prompts cited from Reading Lab & Form 990.',
      philPrompt: 'Are all attachments cited for CA Youth & Family Center?',
      philAnswer:
        'Yes. All 4 NOFO prompts cite FY25 Form 990 Part IX, Reading Lab gains, and Pantry household totals.',
      philCitations: ['NOFO §4.1-4.4', 'FY25_Form_990.pdf'],
    },
  },
  {
    tabId: 'donors',
    cardPage: 'donors',
    tabLabel: 'Donors',
    accent: '#db2777',
    softBg: 'rgba(219, 39, 119, 0.14)',
    walkthrough: {
      targetCardKey: 'today',
      beat2Kind: 'phil-ask',
      inspectLabel: 'Inspecting card',
      actLabel: 'Asking Phil about sponsors',
      stagedTitle: '4 supporters worth a note today',
      stagedDetail: 'Elena Vance ($5,000), Harbor Hardware ($1,500), Marcus & Tia Webb ($450).',
      philPrompt: 'Who gave last fall and has not RSVPed for Saturday?',
      philAnswer:
        '3 past Fall Supper sponsors (Oakridge Bakery, Dr. Sonia Patel, Bay Transit Credit) have not RSVPed yet.',
      philCitations: ['Givebutter Fall 2025', 'Eventbrite Supper RSVPs'],
    },
  },
  {
    tabId: 'programs',
    cardPage: 'programs',
    tabLabel: 'Programs',
    accent: '#0d9488',
    softBg: 'rgba(13, 148, 136, 0.15)',
    walkthrough: {
      targetCardKey: 'pantry-stock',
      beat2Kind: 'build-card',
      inspectLabel: 'Inspecting card',
      actLabel: 'Building custom Phil card',
      stagedTitle: 'Food pantry stock · 2 staples under 3 days',
      stagedDetail: 'Jasmine rice (2 days left) and shelf-stable milk (3 days left).',
      philPrompt: 'How many pounds of produce do we need for Saturday?',
      philAnswer:
        'Based on 92 Saturday RSVPs and 18.5 lbs average basket weight, order 1,700 lbs of produce.',
      philCitations: ['Weekly sign-in sheet.xlsx', 'Distribution log'],
    },
  },
  {
    tabId: 'events',
    cardPage: 'events',
    tabLabel: 'Events',
    accent: '#f4703a',
    softBg: 'rgba(244, 112, 58, 0.14)',
    walkthrough: {
      targetCardKey: 'supper-rsvps',
      beat2Kind: 'phil-ask',
      inspectLabel: 'Inspecting card',
      actLabel: 'Asking Phil for room plan',
      stagedTitle: 'Fall Community Supper · 148 of 160 RSVPs',
      stagedDetail: '10 sponsor tables set in Main Gymnasium with 14 kitchen crew.',
      philPrompt: 'Which volunteers still need Saturday Supper table assignments?',
      philAnswer:
        '4 check-in volunteers and 2 bilingual table hosts are confirmed without room assignments yet.',
      philCitations: ['Eventbrite Supper #148', 'Center Room Schedule'],
    },
  },
  {
    tabId: 'verification',
    cardPage: 'verification',
    tabLabel: 'Compliance',
    accent: '#0f766e',
    softBg: 'rgba(15, 118, 110, 0.15)',
    walkthrough: {
      targetCardKey: 'audit-trail',
      beat2Kind: 'approve',
      inspectLabel: 'Inspecting card',
      actLabel: 'Verifying 990 compliance',
      stagedTitle: 'Immutable audit trail · 1,285 verified events',
      stagedDetail: 'US-FED 501(c)(3) and California AB 488 standing verified.',
      philPrompt: 'When is our next California AB 488 or 990 filing?',
      philAnswer:
        'California RRF-1 and IRS Form 990 are current; next annual renewal opens May 15, 2027.',
      philCitations: ['audit_logs RLS', 'CA_AB488_Receipt.pdf'],
    },
  },
];

export interface CommunityRoomSpec extends CommunityRoomTabMeta {
  title: string;
  subtitle: string;
  freshnessLabel: string;
  brief: ReactNode;
  registry: CardRegistry;
  defaults: readonly LayoutSeed[];
  modules: readonly CardModule[];
}
