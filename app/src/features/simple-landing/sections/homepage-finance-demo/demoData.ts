/**
 * The fictional organization behind the homepage Finance demo.
 *
 * Bright Harbor Youth Initiative and Christina Alvarez are illustrative, every
 * figure here is demo data, and the section says so on screen. It lives in one
 * module so the panels, the Phil dock and the tests all read the same numbers:
 * the inbox count a visitor clears in Spending is the same count the Overview
 * and the Phil capsule show.
 */
import type { ComponentType } from 'react';
import {
  BookOpen,
  CircleDollarSign,
  FileCheck2,
  FileText,
  Globe,
  Heart,
  Home,
  Layers,
  LayoutDashboard,
  MessageSquare,
  ReceiptText,
  WalletCards,
} from 'lucide-react';

export type FinanceView = 'overview' | 'money-in' | 'spending' | 'funds' | 'reporting';

export type DemoIcon = ComponentType<{ size?: number | string }>;

export interface ViewSpec {
  id: FinanceView;
  label: string;
  icon: DemoIcon;
  title: string;
  description: string;
}

/** The five real Finance primaries, in the order the workspace shows them. */
export const VIEWS: readonly ViewSpec[] = [
  {
    id: 'overview',
    label: 'Overview',
    icon: LayoutDashboard,
    title: 'Can we operate',
    description: 'Where the organization stands, and what needs Christina.',
  },
  {
    id: 'money-in',
    label: 'Money In',
    icon: CircleDollarSign,
    title: 'Money arriving',
    description: 'Deposits, gifts, restrictions, and receipts in one arrival ledger.',
  },
  {
    id: 'spending',
    label: 'Spending',
    icon: ReceiptText,
    title: 'Where it went',
    description: 'Every expense matched to a vendor, program, fund, and purpose.',
  },
  {
    id: 'funds',
    label: 'Funds',
    icon: WalletCards,
    title: 'Money with rules',
    description: 'Restricted and unrestricted balances kept separate and current.',
  },
  {
    id: 'reporting',
    label: 'Reporting',
    icon: FileCheck2,
    title: 'Ready to report',
    description: 'Board and 990 readiness built from the work already completed.',
  },
];

export interface InboxItem {
  id: string;
  vendor: string;
  detail: string;
  amount: string;
}

/** Charges Phil has matched and staged; a person confirms each one. */
export const INBOX_ITEMS: readonly InboxItem[] = [
  {
    id: 'exp-1',
    vendor: 'Smart & Final',
    detail: 'Food program supplies · Phil matched to Family stability',
    amount: '$412.18',
  },
  {
    id: 'exp-2',
    vendor: 'City Recreation Dept',
    detail: 'Field rental for summer camp · Phil matched to Community care',
    amount: '$280.00',
  },
  {
    id: 'exp-3',
    vendor: 'PG&E',
    detail: 'August utilities · Phil matched to Operations',
    amount: '$389.55',
  },
];

/** Charges still being matched, which never reach the inbox in the demo. */
export const MATCHING_COUNT = 4;

export interface Gift {
  id: string;
  name: string;
  detail: string;
  amount: string;
  receiptSent: boolean;
}

export const GIFTS: readonly Gift[] = [
  {
    id: 'g1',
    name: 'Mike Wells',
    detail: 'Lifetime $26,000 · unrestricted',
    amount: '$500',
    receiptSent: false,
  },
  {
    id: 'g2',
    name: 'Carmen Reyes',
    detail: 'Food program · donor restricted',
    amount: '$700',
    receiptSent: true,
  },
  {
    id: 'g3',
    name: 'Hernandez Family Foundation',
    detail: 'Youth housing grant, installment 3 of 4',
    amount: '$12,500',
    receiptSent: true,
  },
  {
    id: 'g4',
    name: 'Autumn benefit ticket sales',
    detail: '86 tickets · unrestricted',
    amount: '$17,200',
    receiptSent: true,
  },
];

export const money = (n: number): string => `$${n.toLocaleString('en-US')}`;

export interface Fund {
  name: string;
  kind: 'Unrestricted' | 'Board designated' | 'Donor restricted';
  amount: string;
  /** Share of the $412,800 total, in percent. */
  share: number;
}

export const FUNDS: readonly Fund[] = [
  { name: 'General operations', kind: 'Unrestricted', amount: '$238,400', share: 58 },
  { name: 'Reserve', kind: 'Board designated', amount: '$48,000', share: 12 },
  { name: 'Youth housing', kind: 'Donor restricted', amount: '$48,300', share: 12 },
  { name: 'Family stability', kind: 'Donor restricted', amount: '$36,100', share: 9 },
  { name: 'Community care', kind: 'Donor restricted', amount: '$22,000', share: 5 },
  { name: 'Scholarship', kind: 'Donor restricted', amount: '$20,000', share: 4 },
];

export interface ReportRow {
  label: string;
  note: string;
}

/** The board packet sections that are already done; the narrative is the open one. */
export const REPORT_ROWS: readonly ReportRow[] = [
  { label: 'Program spend summary', note: 'Built from coded expenses' },
  { label: 'Restricted fund schedule', note: 'Ties to fund balances' },
  { label: 'Cash position and runway', note: 'Live from linked accounts' },
  { label: '990 workpapers draft', note: 'Ready for the accountant' },
];

/** Two-letter tile for a ledger row: the initials of the first two words. */
export const monogram = (name: string): string =>
  name
    .split(' ')
    .slice(0, 2)
    .map((part) => part[0] ?? '')
    .join('');

export interface RailItem {
  icon: DemoIcon;
  label: string;
  /** The demo workspace this door opens; absent means the door is drawn but inert. */
  door?: 'grants' | 'donors' | 'programs' | 'financials';
}

/** The workspace doors on the real rail, in the real order. Events is left off:
 *  it is reserved for the higher tiers and the homepage does not sell it. */
export const RAIL_ITEMS: readonly RailItem[] = [
  { icon: Home, label: 'Home' },
  { icon: FileText, label: 'Grants', door: 'grants' },
  { icon: Heart, label: 'Donors', door: 'donors' },
  { icon: Globe, label: 'Giving Map' },
  { icon: Layers, label: 'Programs', door: 'programs' },
  { icon: CircleDollarSign, label: 'Finance', door: 'financials' },
];

/** The tools below the divider. */
export const RAIL_TOOLS: readonly RailItem[] = [
  { icon: BookOpen, label: 'Memory' },
  { icon: Layers, label: 'Files' },
  { icon: MessageSquare, label: 'Chat' },
];
