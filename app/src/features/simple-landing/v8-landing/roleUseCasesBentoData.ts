import type { AudienceRoleKey } from './positionPersonasData';
import { SECONDARY_ROLE_USE_CASES } from './roleUseCasesSecondaryData';

export type BentoLayoutVariant =
  | 'charities-default'
  | 'donors-tall-left'
  | 'foundations-asymmetric'
  | 'board-featured-right'
  | 'corporate-wide-bottom'
  | 'beneficiaries-mosaic';

export interface RoleBentoTimelineStep {
  when: string;
  step: string;
}

export interface RoleUseCaseCard {
  id: string;
  slot: 'a' | 'b' | 'c' | 'd';
  badge: string;
  title: string;
  description: string;
  accentHex: string;
  accentRgb: string;
  timeline: ReadonlyArray<RoleBentoTimelineStep>;
}

export interface RoleUseCasesBentoConfig {
  roleKey: AudienceRoleKey;
  roleLabel: string;
  kicker: string;
  headline: string;
  layoutVariant: BentoLayoutVariant;
  cards: ReadonlyArray<RoleUseCaseCard>;
}

export const ROLE_BENTO_TABS: ReadonlyArray<{ key: AudienceRoleKey; label: string }> = [
  { key: 'staff', label: 'Charities' },
  { key: 'board', label: 'Board Members' },
  { key: 'foundations', label: 'Foundations' },
  { key: 'corporate', label: 'Corporate' },
  { key: 'donors_volunteers', label: 'Donors & Volunteers' },
  { key: 'beneficiaries', label: 'Beneficiaries' },
];

export const ROLE_USE_CASES_BENTO: Record<AudienceRoleKey, RoleUseCasesBentoConfig> = {
  staff: {
    roleKey: 'staff',
    roleLabel: 'Charities',
    kicker: 'Use Cases',
    headline: 'One connected record for your entire mission.',
    layoutVariant: 'charities-default',
    cards: [],
  },
  donors_volunteers: {
    roleKey: 'donors_volunteers',
    roleLabel: 'Donors & Volunteers',
    kicker: 'Use Cases · Donors & Volunteers',
    headline: 'See every gift and volunteer hour turn into verified impact.',
    layoutVariant: 'donors-tall-left',
    cards: [
      {
        id: 'dv-receipts',
        slot: 'a',
        badge: 'TAX & GIVING',
        title: 'Instant IRS receipts & impact ledger',
        description:
          'Every gift is captured once, linked to the program it supports, and kept ready for tax season.',
        accentHex: '#f472b6',
        accentRgb: '244, 114, 182',
        timeline: [
          { when: 'Day 1', step: '501(c)(3) receipt issued automatically' },
          { when: 'Over the season', step: 'Gift linked to real program milestones' },
          { when: 'Tax time', step: 'Complete giving history ready in one tap' },
        ],
      },
      {
        id: 'dv-shifts',
        slot: 'b',
        badge: 'VOLUNTEER SHIFTS',
        title: 'One-tap shifts & Wallet pass check-in',
        description:
          'Your pass stays synced as shifts happen, turning every check-in into a verified record over time.',
        accentHex: '#38bdf8',
        accentRgb: '56, 189, 248',
        timeline: [
          { when: 'Before shift', step: 'Reserve a spot and sync your Wallet pass' },
          { when: 'At check-in', step: 'Quick QR scan logs your hours automatically' },
          { when: 'All year', step: 'Verified service history compounds for you' },
        ],
      },
      {
        id: 'dv-matching',
        slot: 'c',
        badge: 'MATCHING GIFTS',
        title: 'Employer match in two clicks',
        description:
          'Reuse your verified gifts and volunteer hours for corporate matching without hunting for forms.',
        accentHex: '#facc15',
        accentRgb: '250, 204, 21',
        timeline: [
          { when: 'After giving', step: 'Eligible receipts & hours bundled automatically' },
          { when: 'At submission', step: 'Employer match verified from the same record' },
        ],
      },
      {
        id: 'dv-updates',
        slot: 'd',
        badge: 'COMMUNITY PULSE',
        title: 'Verified local updates',
        description:
          'Follow how neighborhood programs progress over the months straight from the team on the ground.',
        accentHex: '#2dd4bf',
        accentRgb: '45, 212, 191',
        timeline: [
          { when: 'Each week', step: 'Field outcomes recorded by program staff' },
          { when: 'Over time', step: 'Milestones shared back to supporters who helped' },
        ],
      },
    ],
  },
  foundations: {
    roleKey: 'foundations',
    roleLabel: 'Foundations',
    kicker: 'Use Cases · Foundations',
    headline: 'Citation-grounded grant oversight without chasing spreadsheets.',
    layoutVariant: 'foundations-asymmetric',
    cards: [
      {
        id: 'fn-reporting',
        slot: 'a',
        badge: 'LIVE GRANT REPORTING',
        title: 'Real-time restricted spend with source citations',
        description:
          'Follow how awarded funds move from agreement to program outcomes without waiting on quarterly PDFs.',
        accentHex: '#c084fc',
        accentRgb: '192, 132, 252',
        timeline: [
          { when: 'At award', step: 'Covenants and budget caps stored on the record' },
          { when: 'Each month', step: 'Ledger spend and invoices cited automatically' },
          { when: 'At renewal', step: 'Full verified history ready for review' },
        ],
      },
      {
        id: 'fn-compliance',
        slot: 'b',
        badge: 'COMPLIANCE',
        title: 'CA AB 488 & IRS Pub 78 live status',
        description:
          'Continuous registry checks keep standing current from initial vetting through final disbursement.',
        accentHex: '#4ade80',
        accentRgb: '74, 222, 128',
        timeline: [
          { when: 'Before grant', step: 'Federal and state standing verified once' },
          { when: 'Continuously', step: 'Monitored automatically before every tranche' },
        ],
      },
      {
        id: 'fn-portfolio',
        slot: 'c',
        badge: 'PORTFOLIO',
        title: 'Cross-grantee runway & ratios',
        description:
          'See how reserves and direct program pacing evolve across your portfolio as each quarter unfolds.',
        accentHex: '#38bdf8',
        accentRgb: '56, 189, 248',
        timeline: [
          { when: 'Every quarter', step: 'Live ledger ratios update across grantees' },
          { when: 'Board review', step: 'Portfolio health compared on one shared view' },
        ],
      },
      {
        id: 'fn-tranche',
        slot: 'd',
        badge: 'TRANCHE GOVERNANCE',
        title: 'Human-approved disbursements & site visit trail',
        description:
          'Keep field notes, milestone proof, and human release approvals connected across multi-year awards.',
        accentHex: '#ebc969',
        accentRgb: '235, 201, 105',
        timeline: [
          { when: 'Site visit', step: 'Field notes and photos attached to the grantee record' },
          { when: 'Tranche release', step: 'Human sign-off preserved in an append-only trail' },
        ],
      },
    ],
  },
  ...SECONDARY_ROLE_USE_CASES,
};
