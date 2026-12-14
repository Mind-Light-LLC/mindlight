import type { SolutionWorkflowTab } from './solutionShowcaseData';

export const COMMUNITIES_SHOWCASE_ITEMS: readonly SolutionWorkflowTab[] = [
  {
    id: 'every-giving',
    journeyLabel: 'Care for your community',
    title: 'Every.org Giving in iMessage',
    summary:
      'Donate to any verified 501(c)(3) right inside iMessage using Apple Pay, card, or DAF with 0% platform fee and an instant IRS receipt.',
    workspaceTag: 'Giving',
    accent: '#15803d',
    accentBg: '#eef8f1',
    docTitle: 'Every.org · Oak Street Center',
    docBadge: '0% fee',
    docExcerptTitle: 'INSTANT 501(C)(3) DONATION',
    docExcerptBody:
      'Your $150 gift to Oak Street Community Center (EIN 94-3819204) is confirmed via Apple Pay. Tax-deductible receipt #RC-9021 saved to your thread.',
    philHeading: "Phil's instant receipt",
    philAssessment:
      'Employer 1:1 match eligibility detected. Tap once to submit your receipt for an extra $150 corporate match.',
    statusLabel: '100% to mission',
    sources: ['Every.org verified', 'IRS 501(c)(3)'],
    actionLabel: 'Claim employer match',
  },
  {
    id: 'wallet-passes',
    journeyLabel: 'Care for your community',
    title: 'Apple Wallet Check-In Passes',
    summary:
      'Keep one live pass in Apple Wallet for volunteer shifts, community suppers, or pantry pickups, with no app downloads or passwords.',
    workspaceTag: 'Wallet',
    accent: '#c2410c',
    accentBg: '#fff5ed',
    docTitle: 'Oak Street Volunteer Pass',
    docBadge: 'Live .pkpass',
    docExcerptTitle: 'APPLE WALLET · SATURDAY PANTRY',
    docExcerptBody:
      'Maya Lin · 38 verified volunteer hours · Next shift: Sat 10:00 AM (Senior Route Boxes). Pass updates automatically if schedule changes.',
    philHeading: "Phil's pass sync",
    philAssessment:
      'Your 38th verified hour is logged and your Apple Wallet pass updated automatically. Rotating QR code protects your privacy at check-in.',
    statusLabel: '38 hrs verified',
    sources: ['Apple Wallet', 'Shift check-in'],
    actionLabel: 'View live pass',
  },
  {
    id: 'shift-texting',
    journeyLabel: 'Care for your community',
    title: 'Volunteer Shift Coordination',
    summary:
      "Claim open shifts, swap times, or ask what to bring with a quick text to Phil, synced straight to the nonprofit's roster.",
    workspaceTag: 'Shifts',
    accent: '#2563eb',
    accentBg: '#eff6ff',
    docTitle: 'iMessage · Phil',
    docBadge: '2-way text',
    docExcerptTitle: 'LIVE SHIFT REPLY',
    docExcerptBody:
      'You: "I can help pack senior route boxes Saturday morning!" Phil: "You are confirmed for Sat 10 AM at Oak St. Hall. Bringing 2 extra vests!"',
    philHeading: "Phil's roster sync",
    philAssessment:
      'Added to Saturday Pantry roster and sent a reminder 2 hours before start time. Zero signup portals or logins needed.',
    statusLabel: 'Shift confirmed',
    sources: ['iMessage thread', 'Pantry roster'],
    actionLabel: 'Add to calendar',
  },
  {
    id: 'private-benefits',
    journeyLabel: 'Get help from your community',
    title: 'Private Family Benefits',
    summary:
      'Check pantry hours, pickup windows, and community programs privately in your preferred language with zero personal data exposed.',
    workspaceTag: 'Neighbors',
    accent: '#6d28d9',
    accentBg: '#f5f1ff',
    docTitle: 'Oak Street Services Pass',
    docBadge: 'Private pass',
    docExcerptTitle: 'DIGNITY-FIRST ACCESS',
    docExcerptBody:
      'Saturday Family Pantry pickup window: 10:00 AM to 12:30 PM at Oak Street Hall. Show your private Wallet QR code, no paper forms at the door.',
    philHeading: "Phil's privacy guard",
    philAssessment:
      'Family details stay strictly encrypted and visible only to your assigned caseworker. Never shared with donors or outside systems.',
    statusLabel: '100% private',
    sources: ['Private Wallet QR', 'Bilingual SMS'],
    actionLabel: 'Get directions',
  },
  {
    id: 'year-end-receipts',
    journeyLabel: 'Get help from your community',
    title: 'Instant 501(c)(3) Receipts',
    summary:
      'Pull all of your annual charitable gifts and verified volunteer hours in one clean tax-ready summary with a single text.',
    workspaceTag: 'Receipts',
    accent: '#be185d',
    accentBg: '#fdf2f7',
    docTitle: '2026_Giving_Summary.pdf',
    docBadge: 'Tax ready',
    docExcerptTitle: 'CONSOLIDATED ANNUAL STATEMENT',
    docExcerptBody:
      'Total 2026 tax-deductible gifts: $1,250 across 3 verified 501(c)(3) organizations · 38 verified community volunteer hours.',
    philHeading: "Phil's tax summary",
    philAssessment:
      'Every EIN and gift date verified for IRS filing. Download your consolidated PDF or ask Phil anytime by text.',
    statusLabel: 'Free forever',
    sources: ['Every.org', 'Verified EINs'],
    actionLabel: 'Download PDF',
  },
];
