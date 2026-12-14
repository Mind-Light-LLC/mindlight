import { BENEFICIARIES_PERSONA, CORPORATE_PERSONA } from './corporatePersonaData';

export type AudienceRoleKey =
  'staff' | 'board' | 'foundations' | 'corporate' | 'donors_volunteers' | 'beneficiaries';

export interface WalletPassSpec {
  badge: string;
  title: string;
  holder: string;
  accentFrom: string;
  accentTo: string;
  accentText: string;
  primaryLabel: string;
  primaryValue: string;
  secondaryLabel: string;
  secondaryValue: string;
  footerLeft: string;
  footerRight: string;
  serial: string;
}

export interface StreamMessage {
  id: string;
  from: 'user' | 'phil';
  text: string;
  tapback?: '👍' | '❤️';
  kind?: 'text' | 'wallet-pass';
  readTime?: string;
}

export interface PositionPersonaSpec {
  key: AudienceRoleKey;
  label: string;
  shortLabel: string;
  personName: string;
  roleTitle: string;
  hasAppleWallet?: boolean;
  wallet: WalletPassSpec;
  messages: ReadonlyArray<StreamMessage>;
}

export const POSITION_PERSONAS: ReadonlyArray<PositionPersonaSpec> = [
  {
    key: 'staff',
    label: 'Charities',
    shortLabel: 'Charities',
    personName: 'Christina Alvarez',
    roleTitle: 'Executive Director',
    wallet: {
      badge: 'STAFF PASS',
      title: 'Oak Street Community Center',
      holder: 'Christina Alvarez · Executive Director',
      accentFrom: '#1f232e',
      accentTo: '#11131a',
      accentText: '#ebc969',
      primaryLabel: 'WAITING SIGN-OFF',
      primaryValue: '2 items',
      secondaryLabel: 'AUTHORITY',
      secondaryValue: 'Approve & Auto',
      footerLeft: 'Oak Street',
      footerRight: 'Verified',
      serial: 'ML-ST-9548-01',
    },
    messages: [
      {
        id: 's1',
        from: 'user',
        text: 'Running between site visits right now',
      },
      {
        id: 's2',
        from: 'user',
        text: 'Anything waiting on my sign-off before 5?',
        tapback: '👍',
      },
      {
        id: 's3',
        from: 'phil',
        text: 'Just two things for today.',
      },
      {
        id: 's4',
        from: 'phil',
        text: 'East Bay Produce sent their $1,840 invoice for the pantry, and the California Youth grant draft is ready for your eyes.',
      },
      {
        id: 's5',
        from: 'user',
        text: 'Go ahead and approve the produce bill, and pin the grant draft to Home for tonight.',
        tapback: '❤️',
      },
      {
        id: 's6',
        from: 'phil',
        text: 'Done! Produce invoice is approved and logged, and your grant draft is pinned right at the top of Home.',
      },
    ],
  },
  {
    key: 'board',
    label: 'Board Members',
    shortLabel: 'Board',
    personName: 'David Park',
    roleTitle: 'Board Treasurer',
    wallet: {
      badge: 'BOARD CREDENTIAL',
      title: 'Oak Street Community Center',
      holder: 'David Park · Board Treasurer',
      accentFrom: '#132a22',
      accentTo: '#0c1b16',
      accentText: '#6ee7b7',
      primaryLabel: 'OPERATING CASH',
      primaryValue: '$218,400',
      secondaryLabel: 'RESTRICTED',
      secondaryValue: '$84,400',
      footerLeft: '6.4 mo runway',
      footerRight: 'Board Member',
      serial: 'ML-BD-4410-02',
    },
    messages: [
      {
        id: 'b1',
        from: 'user',
        text: 'Walking into finance committee in 5 mins.',
      },
      {
        id: 'b2',
        from: 'user',
        text: 'Where are we on unrestricted cash vs restricted grants today?',
        tapback: '👍',
      },
      {
        id: 'b3',
        from: 'phil',
        text: 'You have $218,400 in unrestricted operating cash, which gives you 6.4 months of runway.',
      },
      {
        id: 'b4',
        from: 'phil',
        text: 'Restricted grant funds are sitting cleanly separate at $84,400 across your three active awards.',
      },
      {
        id: 'b5',
        from: 'user',
        text: 'Awesome. What was our program expense ratio on last year’s 990?',
        tapback: '❤️',
      },
      {
        id: 'b6',
        from: 'phil',
        text: '88.8% went straight to direct programs and 11.2% to management and general.',
      },
    ],
  },
  {
    key: 'foundations',
    label: 'Foundations',
    shortLabel: 'Foundations',
    personName: 'Claire Morales',
    roleTitle: 'Program Officer',
    wallet: {
      badge: 'GRANT PARTNER',
      title: 'Alameda Nutrition',
      holder: 'Claire Morales · Bay Area Foundation',
      accentFrom: '#231934',
      accentTo: '#130e1e',
      accentText: '#d8b4fe',
      primaryLabel: 'DRAWDOWN',
      primaryValue: '64% spent',
      secondaryLabel: 'STANDING',
      secondaryValue: 'Verified',
      footerLeft: 'Bay Area Foundation',
      footerRight: 'Active',
      serial: 'ML-FN-2014-07',
    },
    messages: [
      {
        id: 'f1',
        from: 'user',
        text: 'Hey Phil, how is Oak Street tracking on their Q3 pantry goals?',
        tapback: '👍',
      },
      {
        id: 'f2',
        from: 'phil',
        text: 'Really strong! They served 142 households a week this quarter, putting them at 95% of target.',
      },
      {
        id: 'f3',
        from: 'phil',
        text: 'Every dollar drawn down so far has gone directly to meals with zero compliance flags.',
      },
      {
        id: 'f4',
        from: 'user',
        text: 'Love to hear that. Send over their Q3 impact packet once Christina signs off.',
        tapback: '❤️',
      },
      {
        id: 'f5',
        from: 'phil',
        text: 'You got it. I will send it straight to your inbox the moment she approves.',
      },
    ],
  },
  CORPORATE_PERSONA,
  {
    key: 'donors_volunteers',
    label: 'Donors & Volunteers',
    shortLabel: 'Donors & Volunteers',
    personName: 'Maya Lin',
    roleTitle: 'Donor & Volunteer',
    hasAppleWallet: true,
    wallet: {
      badge: 'OAK STREET COMMUNITY',
      title: 'Event & Volunteer Pass',
      holder: 'Maya Lin · 2 Family Spots',
      accentFrom: '#0b2545',
      accentTo: '#07172e',
      accentText: '#7dd3fc',
      primaryLabel: 'PRODUCE SORTING · BAY B',
      primaryValue: 'Sat 8:30 AM',
      secondaryLabel: 'EVENTS SUPPORTED',
      secondaryValue: 'Supper ($150) · Reading Lab ($50)',
      footerLeft: 'Confirmed · Receipt Sent',
      footerRight: 'SAT 8:30 AM',
      serial: 'ML-DV-8821-09',
    },
    messages: [
      {
        id: 'dv1',
        from: 'user',
        text: "Hey Phil! I'd love to support Oak Street this weekend. What events can I donate to or help with?",
        readTime: 'Read 9:41 AM',
      },
      {
        id: 'dv2',
        from: 'phil',
        text: 'Three events are open right now: Saturday Community Supper ($75/table), Youth Reading Lab Benefit, or Produce Sorting at 8:30 AM (2 family spots left).',
      },
      {
        id: 'dv3',
        from: 'user',
        text: 'Put $150 toward the Community Supper and $50 toward Youth Reading Lab, and sign us up for Saturday produce sorting!',
        tapback: '❤️',
        readTime: 'Read 9:42 AM',
      },
      {
        id: 'dv4',
        from: 'phil',
        text: 'All set! Your $200 gift ($150 Supper + $50 Reading Lab) is logged with your 501(c)(3) receipt emailed, and you are confirmed for Saturday at 8:30 AM in Bay B.',
      },
      {
        id: 'dv5',
        from: 'phil',
        text: 'Here is your check-in pass for Apple Wallet:',
        kind: 'wallet-pass',
      },
    ],
  },
  BENEFICIARIES_PERSONA,
];

export function getPositionPersona(key: AudienceRoleKey): PositionPersonaSpec {
  return POSITION_PERSONAS.find((p) => p.key === key) ?? POSITION_PERSONAS[0];
}
