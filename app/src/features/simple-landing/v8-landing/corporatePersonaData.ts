import type { PositionPersonaSpec } from './positionPersonasData';

export const CORPORATE_PERSONA: PositionPersonaSpec = {
  key: 'corporate',
  label: 'Corporate',
  shortLabel: 'Corporate',
  personName: 'Marcus Vance',
  roleTitle: 'Head of CSR & Social Impact',
  wallet: {
    badge: 'CORPORATE IMPACT',
    title: 'Acme Cloud Impact',
    holder: 'Marcus Vance · Head of CSR',
    accentFrom: '#2b1d12',
    accentTo: '#17100a',
    accentText: '#fb923c',
    primaryLabel: 'MATCH POOL',
    primaryValue: '$50,000 active',
    secondaryLabel: 'VOLUNTEER HOLDS',
    secondaryValue: '15 spots · Sat Pantry',
    footerLeft: 'Acme Cloud',
    footerRight: 'Verified',
    serial: 'ML-CR-7720-04',
  },
  messages: [
    {
      id: 'cr1',
      from: 'user',
      text: 'Can you hold 15 Saturday pantry spots for our engineering team at Oak Street?',
      tapback: '👍',
    },
    {
      id: 'cr2',
      from: 'phil',
      text: 'All 15 spots are held for Saturday at 9 AM! Their nonprofit standing is verified and current.',
    },
    {
      id: 'cr3',
      from: 'user',
      text: 'Great, let’s match those shifts with a $2,500 employee grant.',
      tapback: '❤️',
    },
    {
      id: 'cr4',
      from: 'phil',
      text: 'Staged $2,500 from your Q4 Employee Match Pool with zero fees, ready for your sign-off whenever you want.',
    },
    {
      id: 'cr5',
      from: 'user',
      text: 'How many verified volunteer hours does our team have this quarter?',
      tapback: '👍',
    },
    {
      id: 'cr6',
      from: 'phil',
      text: '184 verified hours across 4 local nonprofits, all synced to your CSR report.',
    },
  ],
};

export const BENEFICIARIES_PERSONA: PositionPersonaSpec = {
  key: 'beneficiaries',
  label: 'Beneficiaries',
  shortLabel: 'Beneficiaries',
  personName: 'Rosa Mendez',
  roleTitle: 'Community Member',
  hasAppleWallet: true,
  wallet: {
    badge: 'OAK STREET SERVICES',
    title: 'Community Benefits',
    holder: 'Rosa Mendez · Verified Household',
    accentFrom: '#0d3b3e',
    accentTo: '#071f22',
    accentText: '#5eead4',
    primaryLabel: 'PANTRY PICKUP',
    primaryValue: 'Sat 9:00 AM',
    secondaryLabel: 'ACTIVE SERVICES',
    secondaryValue: 'Bay A · Reading Lab',
    footerLeft: 'Private & Confidential',
    footerRight: 'Verified Pass',
    serial: 'ML-BN-1042-05',
  },
  messages: [
    {
      id: 'bn1',
      from: 'user',
      text: 'Hi Phil, what time is my family food pantry pickup this Saturday?',
      tapback: '👍',
    },
    {
      id: 'bn2',
      from: 'phil',
      text: 'Your fresh produce and dairy basket is reserved for Saturday at 9:00 AM at Oak Street Bay A.',
    },
    {
      id: 'bn3',
      from: 'user',
      text: 'And did Mateo and Sofia get into Tuesday Reading Lab?',
      tapback: '❤️',
    },
    {
      id: 'bn4',
      from: 'phil',
      text: 'Yes! Both are confirmed in Room 2B from 3:30 to 5:00 PM with snacks included, and your $280 winter utility credit was approved today.',
    },
    {
      id: 'bn5',
      from: 'phil',
      text: 'Tap your Apple Wallet pass at pickup:',
      kind: 'wallet-pass',
    },
  ],
};
