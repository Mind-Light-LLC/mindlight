import {
  Briefcase,
  CalendarCheck,
  CalendarClock,
  CheckCircle2,
  Compass,
  HeartHandshake,
  Landmark,
  Receipt,
  ShieldCheck,
  Sparkles,
  Users,
  Wallet,
} from 'lucide-react';
import type { DisciplineFocusBundle } from './disciplineFocusCallouts';
import { EXTRA_FOCUS_BUNDLES } from './disciplineFocusExtraCallouts';

// Dashboard room color tokens so every icon matches its exact workspace room.
const C_FIN = { accentHex: '#4ade80', accentRgb: '74, 222, 128' };
const C_GRT = { accentHex: '#c084fc', accentRgb: '192, 132, 252' };
const C_DNR = { accentHex: '#f472b6', accentRgb: '244, 114, 182' };
const C_PRG = { accentHex: '#2dd4bf', accentRgb: '45, 212, 191' };
const C_EVT = { accentHex: '#f4703a', accentRgb: '244, 112, 58' };
const C_VER = { accentHex: '#38bdf8', accentRgb: '56, 189, 248' };

export const COMMUNITY_FOCUS_BUNDLES: Record<
  'corporate' | 'donors_volunteers' | 'beneficiaries',
  DisciplineFocusBundle
> = {
  corporate: {
    theme: {
      accentHex: '#fb923c',
      accentRgb: '251, 146, 60',
      workspaceAccent: '#c2410c',
      workspaceSoftBg: 'rgba(251, 146, 60, 0.16)',
    },
    laptopCallouts: [
      {
        id: 'corp-match',
        title: '1:1 Employee Match Pool',
        detail: 'Track matching budget caps, verify employee gifts, and approve payout batches.',
        icon: Briefcase,
        ...C_FIN,
        targetRoomIdx: 0,
        staggerX: 0,
        rotateDeg: -1.0,
      },
      {
        id: 'corp-shifts',
        title: 'Group Volunteer Shifts',
        detail: 'Book Saturday team shifts, manage employee rosters, and log verified CSR hours.',
        icon: CalendarCheck,
        ...C_PRG,
        targetRoomIdx: 2,
        staggerX: 20,
        rotateDeg: 0.9,
      },
      {
        id: 'corp-vetting',
        title: 'AB 488 & 501(c)(3) Vetting',
        detail:
          'Confirm every recipient charity is in good standing before corporate funds release.',
        icon: ShieldCheck,
        ...C_VER,
        targetRoomIdx: 1,
        staggerX: -8,
        rotateDeg: -0.7,
      },
    ],
    phoneCallouts: [
      {
        id: 'corp-phone-pool',
        title: 'Live Match Pool Balance',
        detail: 'Ask Phil how much of the Q4 employee matching pool remains anytime.',
        icon: Landmark,
        ...C_FIN,
        staggerX: -12,
        rotateDeg: -1.1,
      },
      {
        id: 'corp-phone-roster',
        title: 'Team Shift Headcount',
        detail: 'Check Saturday volunteer sign-ups and send arrival instructions by text.',
        icon: Users,
        ...C_PRG,
        staggerX: 16,
        rotateDeg: 0.9,
      },
      {
        id: 'corp-phone-vet',
        title: 'Quick Charity Vetting',
        detail: 'Verify an employee-nominated nonprofit passes 501(c)(3) checks on the spot.',
        icon: CheckCircle2,
        ...C_VER,
        staggerX: -6,
        rotateDeg: -0.6,
      },
      {
        id: 'corp-phone-events',
        title: 'Sponsor Table RSVPs',
        detail: 'Track corporate table attendance and host notes for community dinners.',
        icon: CalendarClock,
        ...C_EVT,
        staggerX: 14,
        rotateDeg: 0.8,
      },
      {
        id: 'corp-phone-esg',
        title: 'Instant CSR Impact Brief',
        detail: 'Pull verified employee hours and matched dollars for quarterly ESG updates.',
        icon: Sparkles,
        ...C_GRT,
        staggerX: -10,
        rotateDeg: -0.8,
      },
      {
        id: 'corp-phone-approve',
        title: 'One-Tap Match Sign-Off',
        detail: 'Approve queued employee matching disbursements directly over iMessage.',
        icon: HeartHandshake,
        ...C_DNR,
        staggerX: 10,
        rotateDeg: 0.6,
      },
    ],
  },
  donors_volunteers: {
    theme: {
      accentHex: '#7dd3fc',
      accentRgb: '125, 211, 252',
      workspaceAccent: '#0284c7',
      workspaceSoftBg: 'rgba(125, 211, 252, 0.16)',
    },
    laptopCallouts: [
      {
        id: 'donor-giving',
        title: 'Fund-Level Impact History',
        detail:
          'See every gift, the exact restricted fund backed, and verified community outcomes.',
        icon: HeartHandshake,
        ...C_DNR,
        targetRoomIdx: 0,
        staggerX: 0,
        rotateDeg: -1.0,
      },
      {
        id: 'donor-shifts',
        title: 'Volunteer Shift Scheduling',
        detail: 'Claim pantry or reading-lab shifts and track verified hours for employer VTO.',
        icon: CalendarClock,
        ...C_PRG,
        targetRoomIdx: 1,
        staggerX: 20,
        rotateDeg: 0.8,
      },
      {
        id: 'donor-receipts',
        title: 'Instant 501(c)(3) Receipts',
        detail: 'Download IRS-ready tax receipts and trigger corporate 1:1 matching in one click.',
        icon: Receipt,
        ...C_FIN,
        targetRoomIdx: 2,
        staggerX: -10,
        rotateDeg: -0.7,
      },
    ],
    phoneCallouts: [
      {
        id: 'donor-phone-wallet',
        title: 'Live Apple Wallet Pass',
        detail: 'Carry your QR shift check-in pass, next shift time, and YTD verified hours.',
        icon: Wallet,
        ...C_PRG,
        staggerX: -12,
        rotateDeg: -1.2,
      },
      {
        id: 'donor-phone-shift',
        title: 'Text to Claim or Move Shifts',
        detail: 'Confirm Saturday pantry shifts or reschedule conversationally in iMessage.',
        icon: CalendarClock,
        ...C_EVT,
        staggerX: 18,
        rotateDeg: 1.0,
      },
      {
        id: 'donor-phone-receipt',
        title: 'Receipts on Demand',
        detail: 'Ask Phil for your latest 501(c)(3) receipt or year-to-date total in seconds.',
        icon: Receipt,
        ...C_FIN,
        staggerX: -6,
        rotateDeg: -0.6,
      },
      {
        id: 'donor-phone-match',
        title: '1:1 Employer Match Check',
        detail: 'Submit your gift receipt for automatic corporate matching in one reply.',
        icon: HeartHandshake,
        ...C_DNR,
        staggerX: 14,
        rotateDeg: 0.8,
      },
      {
        id: 'donor-phone-discover',
        title: 'Find Local Nonprofits',
        detail: 'Ask Phil which verified Oakland causes need volunteers or donors this week.',
        icon: Compass,
        ...C_VER,
        staggerX: -10,
        rotateDeg: -0.8,
      },
      {
        id: 'donor-phone-impact',
        title: 'Cited Impact Updates',
        detail: 'See exactly how your contribution supported neighborhood meals and tutoring.',
        icon: Sparkles,
        ...C_GRT,
        staggerX: 10,
        rotateDeg: 0.7,
      },
    ],
  },
  beneficiaries: EXTRA_FOCUS_BUNDLES.beneficiaries,
};
