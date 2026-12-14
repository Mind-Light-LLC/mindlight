export type ApprovalStatus = 'pending' | 'approving' | 'approved' | 'held';
export type QueueId = 'grant' | 'wire' | 'appeal' | 'board';

export interface GovernanceQueueItem {
  id: QueueId;
  tabLabel: string;
  workspace: 'Grants' | 'Finances' | 'Donors' | 'Programs';
  accent: string;
  accentBg: string;
  accentBorder: string;
  heading: string;
  amount: string;
  policyGate: string;
  reviewerAvatar: string;
  reviewerLine: string;
  beforeText: string;
  afterText: string;
  receiptId: string;
  approvedTime: string;
  heldSubline: string;
  primaryCta: string;
  approvedBadge: string;
}

export const GOVERNANCE_QUEUE_ITEMS: readonly GovernanceQueueItem[] = [
  {
    id: 'grant',
    tabLabel: 'CA Youth Grant · $125K',
    workspace: 'Grants',
    accent: '#6d28d9',
    accentBg: '#f4f0ff',
    accentBorder: 'rgba(109, 40, 217, 0.25)',
    heading: 'CA Youth & Family Grant Submission',
    amount: '$125,000',
    policyGate: 'Dual-sign-off rule · >$25K',
    reviewerAvatar: '/images/demo-avatars/marcus.jpg?v=2',
    reviewerLine: 'Staged by Phil · Reviewed by Marcus Chen (Grants Lead) · 19 citations verified',
    beforeText: 'Draft locked in Grants · Portal submission paused · $0 committed',
    afterText: 'Submits packet to CA Youth Portal · Locks snapshot · Writes receipt #4812',
    receiptId: '#4812',
    approvedTime: 'Signed off · Dec 10, 9:14 AM · #4812',
    heldSubline: 'Returned to draft · Nothing sent to portal',
    primaryCta: 'Approve & submit',
    approvedBadge: 'Submitted · #4812',
  },
  {
    id: 'wire',
    tabLabel: 'Food Bank Wire · $18.4K',
    workspace: 'Finances',
    accent: '#15803d',
    accentBg: '#eef8f1',
    accentBorder: 'rgba(21, 128, 61, 0.25)',
    heading: 'Valley Food Bank Q4 Vendor Wire',
    amount: '$18,400',
    policyGate: 'Restricted Class 02 · ACH gate',
    reviewerAvatar: '/images/demo-avatars/priya.jpg?v=2',
    reviewerLine:
      'Staged by Phil · Reviewed by Hannah Morales (Operations) · Invoice #INV-304 matched',
    beforeText: 'Invoice #INV-304 staged · Checking ··4419 untouched · $18,400 held',
    afterText: 'Releases $18,400 ACH from Class 02 · Posts to QuickBooks · Writes receipt #4813',
    receiptId: '#4813',
    approvedTime: 'Signed off · Dec 10, 9:16 AM · #4813',
    heldSubline: 'Held in draft · $0 left Checking ··4419',
    primaryCta: 'Approve & release',
    approvedBadge: 'Released · #4813',
  },
  {
    id: 'appeal',
    tabLabel: 'Year-End Appeal · 412',
    workspace: 'Donors',
    accent: '#be185d',
    accentBg: '#fdf0f6',
    accentBorder: 'rgba(190, 24, 93, 0.25)',
    heading: 'Year-End Donor Appeal Dispatch',
    amount: '412 donors',
    policyGate: 'Outward send gate · >50 recipients',
    reviewerAvatar: '/images/demo-avatars/elena.jpg?v=2',
    reviewerLine: 'Staged by Phil · Reviewed by Elena Ortiz (Development) · 0 duplicate households',
    beforeText: '412 personalized letters staged · 0 emails dispatched · Unsubscribes verified',
    afterText: 'Dispatches via oakstreet.org · Logs donor touchpoints · Writes receipt #4814',
    receiptId: '#4814',
    approvedTime: 'Signed off · Dec 10, 9:22 AM · #4814',
    heldSubline: 'Held in drafts · 0 emails sent',
    primaryCta: 'Approve & send',
    approvedBadge: 'Dispatched · #4814',
  },
  {
    id: 'board',
    tabLabel: 'Q4 Board Packet · 7',
    workspace: 'Programs',
    accent: '#0f766e',
    accentBg: '#edf8f7',
    accentBorder: 'rgba(15, 118, 110, 0.25)',
    heading: 'Q4 Board Governance & 990 Packet',
    amount: '7 trustees',
    policyGate: 'External publish gate · Board room',
    reviewerAvatar: '/images/demo-avatars/devon.jpg?v=2',
    reviewerLine: 'Staged by Phil · Reviewed by Devon Brooks (Programs) · 142 households cited',
    beforeText: 'Board packet staged in Drafts · Trustee portal unchanged · 0 files published',
    afterText: 'Publishes PDF to Board Room · Notifies 7 trustees · Writes receipt #4815',
    receiptId: '#4815',
    approvedTime: 'Signed off · Dec 10, 9:28 AM · #4815',
    heldSubline: 'Kept internal · Not shared with board',
    primaryCta: 'Approve & publish',
    approvedBadge: 'Published · #4815',
  },
];
