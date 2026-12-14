import type { RoleUseCasesBentoConfig } from './roleUseCasesBentoData';

export const SECONDARY_ROLE_USE_CASES: Pick<
  Record<'board' | 'corporate' | 'beneficiaries', RoleUseCasesBentoConfig>,
  'board' | 'corporate' | 'beneficiaries'
> = {
  board: {
    roleKey: 'board',
    roleLabel: 'Board Members',
    kicker: 'Use Cases · Board Members',
    headline: 'Fiduciary clarity before every vote and committee meeting.',
    layoutVariant: 'board-featured-right',
    cards: [
      {
        id: 'bd-runway',
        slot: 'a',
        badge: 'CASH & RESERVES',
        title: 'Live runway & restricted balance split',
        description:
          'Track how unrestricted cash and restricted grant balances shift month to month from verified feeds.',
        accentHex: '#4ade80',
        accentRgb: '74, 222, 128',
        timeline: [
          { when: 'Daily', step: 'Bank feeds separate operating and restricted funds' },
          { when: 'Monthly', step: 'Runway trend updates before finance committee' },
        ],
      },
      {
        id: 'bd-990',
        slot: 'b',
        badge: 'FIDUCIARY',
        title: 'Form 990 & audit readiness',
        description:
          'Every transaction ties back to the ledger all year so filings never turn into a year-end scramble.',
        accentHex: '#ebc969',
        accentRgb: '235, 201, 105',
        timeline: [
          { when: 'All year', step: 'Entries stay cited to source receipts and funds' },
          { when: 'At filing', step: 'Form 990 schedules reconcile without rework' },
        ],
      },
      {
        id: 'bd-packets',
        slot: 'c',
        badge: 'BOARD PACKETS',
        title: 'One-click meeting packets & resolution sign-off',
        description:
          'Carry context cleanly from one board cycle to the next with cited briefs and preserved votes.',
        accentHex: '#38bdf8',
        accentRgb: '56, 189, 248',
        timeline: [
          { when: 'Before meeting', step: 'Phil compiles a concise, source-cited packet' },
          { when: 'During review', step: 'Ask follow-ups straight against live numbers' },
          { when: 'After vote', step: 'Resolutions saved in the permanent record' },
        ],
      },
      {
        id: 'bd-audit',
        slot: 'd',
        badge: 'GOVERNANCE LOG',
        title: 'Append-only fiduciary record across every transfer',
        description:
          'Preserve every approval, covenant, and policy decision in one continuous record for future boards.',
        accentHex: '#c084fc',
        accentRgb: '192, 132, 252',
        timeline: [
          { when: 'At approval', step: 'Who signed off and why is timestamped' },
          { when: 'Years later', step: 'Auditors and new trustees see the full chain' },
        ],
      },
    ],
  },
  corporate: {
    roleKey: 'corporate',
    roleLabel: 'Corporate',
    kicker: 'Use Cases · Corporate',
    headline: 'Turn corporate giving and team volunteerism into audited impact.',
    layoutVariant: 'corporate-wide-bottom',
    cards: [
      {
        id: 'cp-vto',
        slot: 'a',
        badge: 'TEAM VOLUNTEERING',
        title: 'Verified VTO & shift check-ins',
        description:
          'Turn group volunteer days into verified participation records without manual sign-in sheets.',
        accentHex: '#38bdf8',
        accentRgb: '56, 189, 248',
        timeline: [
          { when: 'Event day', step: 'Team checks in with one QR scan' },
          { when: 'Afterward', step: 'Verified hours roll straight into CSR logs' },
        ],
      },
      {
        id: 'cp-match',
        slot: 'b',
        badge: 'EMPLOYEE MATCHING',
        title: 'Automated gift matching',
        description:
          'Keep partner vetting and employee gift matching flowing on one continuous compliance check.',
        accentHex: '#f472b6',
        accentRgb: '244, 114, 182',
        timeline: [
          { when: 'When given', step: 'Nonprofit standing verified automatically' },
          { when: 'At payout', step: 'Match tied directly to the verified gift' },
        ],
      },
      {
        id: 'cp-esg',
        slot: 'c',
        badge: 'CSR & ESG',
        title: 'Citation-backed impact reports',
        description:
          'Build annual community impact summaries from real nonprofit milestones captured throughout the year.',
        accentHex: '#4ade80',
        accentRgb: '74, 222, 128',
        timeline: [
          { when: 'All year', step: 'Partner outcomes accumulate on the shared record' },
          { when: 'Annual report', step: 'Export board-ready summaries with citations' },
        ],
      },
      {
        id: 'cp-partners',
        slot: 'd',
        badge: 'PARTNER NETWORK',
        title: 'Direct sponsorships & campaign co-funding',
        description:
          'Follow sponsored campaigns from kickoff to completion alongside vetted community partners.',
        accentHex: '#ebc969',
        accentRgb: '235, 201, 105',
        timeline: [
          { when: 'At kickoff', step: 'Sponsorship terms and compliance verified once' },
          { when: 'Through delivery', step: 'Campaign progress flows back automatically' },
        ],
      },
    ],
  },
  beneficiaries: {
    roleKey: 'beneficiaries',
    roleLabel: 'Beneficiaries',
    kicker: 'Use Cases · Beneficiaries',
    headline: 'Dignity-first access to neighborhood programs and support.',
    layoutVariant: 'beneficiaries-mosaic',
    cards: [
      {
        id: 'bn-wallet',
        slot: 'a',
        badge: 'WALLET PASS',
        title: 'Fast QR check-in with zero paperwork',
        description: 'Your pass stays updated automatically so every visit is quick and familiar.',
        accentHex: '#38bdf8',
        accentRgb: '56, 189, 248',
        timeline: [
          { when: 'First visit', step: 'Pass added to your phone wallet once' },
          { when: 'Every week', step: 'Scan in seconds with updated pickup times' },
        ],
      },
      {
        id: 'bn-sms',
        slot: 'b',
        badge: 'SMS & TEXT',
        title: 'Simple text reminders in your language',
        description:
          'Confirm windows or reschedule by text without downloading an app or repeating your story.',
        accentHex: '#2dd4bf',
        accentRgb: '45, 212, 191',
        timeline: [
          { when: 'Before visit', step: 'Friendly reminder arrives in your language' },
          { when: 'Anytime', step: 'Reply by text to adjust your schedule' },
        ],
      },
      {
        id: 'bn-intake',
        slot: 'c',
        badge: 'ACCESS',
        title: 'Zero-barrier program enrollment',
        description:
          'Share your household details once and carry them smoothly across programs as needs change.',
        accentHex: '#ebc969',
        accentRgb: '235, 201, 105',
        timeline: [
          { when: 'Once', step: 'Enroll with your neighborhood center' },
          { when: 'Ongoing', step: 'Join new programs without refilling forms' },
        ],
      },
      {
        id: 'bn-privacy',
        slot: 'd',
        badge: 'PRIVACY',
        title: 'Private, protected household records',
        description:
          'Your details stay strictly inside your community organization and are never sold or shared for ads.',
        accentHex: '#c084fc',
        accentRgb: '192, 132, 252',
        timeline: [
          { when: 'When shared', step: 'Isolated to your organization’s private record' },
          { when: 'Always', step: 'Never sold, brokered, or used for targeting' },
        ],
      },
    ],
  },
};
