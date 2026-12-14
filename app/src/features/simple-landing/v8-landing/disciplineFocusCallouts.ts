import {
  BellRing,
  Building2,
  CalendarCheck,
  Camera,
  CheckCircle2,
  CheckSquare,
  FileSearch,
  FileText,
  HeartHandshake,
  Landmark,
  MessageSquareText,
  Pin,
  ShieldCheck,
  type LucideIcon,
} from 'lucide-react';
import { COMMUNITY_FOCUS_BUNDLES } from './disciplineFocusCommunityCallouts';
import { EXTRA_FOCUS_BUNDLES } from './disciplineFocusExtraCallouts';
import type { AudienceRoleKey } from './positionPersonasData';

export interface DisciplineThemeSpec {
  accentHex: string;
  accentRgb: string;
  workspaceAccent: string;
  workspaceSoftBg: string;
}

export interface FocusCalloutCard {
  id: string;
  title: string;
  detail: string;
  icon: LucideIcon;
  accentHex?: string;
  accentRgb?: string;
  targetRoomIdx?: number;
  staggerX: number;
  rotateDeg: number;
}

export interface DisciplineFocusBundle {
  theme: DisciplineThemeSpec;
  laptopCallouts: ReadonlyArray<FocusCalloutCard>;
  phoneCallouts: ReadonlyArray<FocusCalloutCard>;
}

// Dashboard room color tokens so every icon matches its exact workspace room.
const C_FIN = { accentHex: '#4ade80', accentRgb: '74, 222, 128' };
const C_GRT = { accentHex: '#c084fc', accentRgb: '192, 132, 252' };
const C_DNR = { accentHex: '#f472b6', accentRgb: '244, 114, 182' };
const C_PRG = { accentHex: '#2dd4bf', accentRgb: '45, 212, 191' };
const C_EVT = { accentHex: '#f4703a', accentRgb: '244, 112, 58' };
const C_VER = { accentHex: '#38bdf8', accentRgb: '56, 189, 248' };
const C_PHL = { accentHex: '#ebc969', accentRgb: '235, 201, 105' };

export const DISCIPLINE_FOCUS_BUNDLES: Record<AudienceRoleKey, DisciplineFocusBundle> = {
  staff: {
    theme: {
      accentHex: '#ebc969',
      accentRgb: '235, 201, 105',
      workspaceAccent: '#b4820a',
      workspaceSoftBg: 'rgba(235, 201, 105, 0.16)',
    },
    laptopCallouts: [
      {
        id: 'staff-cash',
        title: 'Restricted Cash & Runway',
        detail:
          'Separate operating cash from grant-restricted pools with live Plaid and QuickBooks sync.',
        icon: Landmark,
        ...C_FIN,
        targetRoomIdx: 1,
        staggerX: 0,
        rotateDeg: -1.1,
      },
      {
        id: 'staff-grants',
        title: 'Citation-Grounded Grants',
        detail: 'Draft narratives and Q3 funder reports tied straight to verified ledger lines.',
        icon: FileText,
        ...C_GRT,
        targetRoomIdx: 2,
        staggerX: 22,
        rotateDeg: 0.9,
      },
      {
        id: 'staff-donors',
        title: '48-Hour Donor Thank-Yous',
        detail: 'Stage personalized notes and IRS 501(c)(3) receipts for one-tap staff sign-off.',
        icon: HeartHandshake,
        ...C_DNR,
        targetRoomIdx: 3,
        staggerX: -10,
        rotateDeg: -0.7,
      },
      {
        id: 'staff-programs',
        title: 'Programs & Compliance',
        detail: 'Log pantry pickups, publish volunteer shifts, and keep Form 990 audit-ready.',
        icon: CalendarCheck,
        ...C_PRG,
        targetRoomIdx: 4,
        staggerX: 16,
        rotateDeg: 0.6,
      },
    ],
    phoneCallouts: [
      {
        id: 'staff-phone-approve',
        title: 'Approve Bills by Text',
        detail:
          'Sign off on staged vendor invoices between site visits with full audit attribution.',
        icon: CheckSquare,
        ...C_FIN,
        staggerX: -14,
        rotateDeg: -1.1,
      },
      {
        id: 'staff-phone-pin',
        title: 'Pin Drafts to Home',
        detail: 'Tell Phil to pin grant narratives or board packets right to your Home screen.',
        icon: Pin,
        ...C_GRT,
        staggerX: 18,
        rotateDeg: 1.0,
      },
      {
        id: 'staff-phone-donors',
        title: 'Approve Donor Notes',
        detail: 'Review and send 48-hour thank-you drafts with exact fund citations in one tap.',
        icon: HeartHandshake,
        ...C_DNR,
        staggerX: -6,
        rotateDeg: -0.6,
      },
      {
        id: 'staff-phone-photo',
        title: 'Log Delivery Photos',
        detail: 'Snap a pantry invoice or drop-off photo in iMessage to auto-log into Programs.',
        icon: Camera,
        ...C_PRG,
        staggerX: 12,
        rotateDeg: 0.8,
      },
      {
        id: 'staff-phone-events',
        title: 'Live Event Headcount',
        detail: 'Check Saturday supper RSVPs and open volunteer slots while on the move.',
        icon: CalendarCheck,
        ...C_EVT,
        staggerX: -12,
        rotateDeg: -0.9,
      },
      {
        id: 'staff-phone-lookup',
        title: 'Instant Record Lookup',
        detail: 'Ask Phil who gave last fall or what needs sign-off before 5 PM.',
        icon: MessageSquareText,
        ...C_PHL,
        staggerX: 10,
        rotateDeg: 0.7,
      },
    ],
  },
  board: {
    theme: {
      accentHex: '#6ee7b7',
      accentRgb: '110, 231, 183',
      workspaceAccent: '#059669',
      workspaceSoftBg: 'rgba(110, 231, 183, 0.16)',
    },
    laptopCallouts: [
      {
        id: 'board-runway',
        title: 'Fiduciary Runway Posture',
        detail: 'Inspect operating months and restricted balances without operational clutter.',
        icon: Building2,
        ...C_FIN,
        targetRoomIdx: 0,
        staggerX: 0,
        rotateDeg: -1.0,
      },
      {
        id: 'board-990',
        title: 'Form 990 & AB 488 Audit',
        detail: 'Verify Part IX program vs. admin ratios and state registration standing live.',
        icon: ShieldCheck,
        ...C_VER,
        targetRoomIdx: 2,
        staggerX: 20,
        rotateDeg: 0.8,
      },
      {
        id: 'board-resolutions',
        title: 'Resolutions & Immutable Log',
        detail: 'Review append-only approval trails and record formal committee votes.',
        icon: CheckCircle2,
        ...C_GRT,
        targetRoomIdx: 3,
        staggerX: -8,
        rotateDeg: -0.7,
      },
    ],
    phoneCallouts: [
      {
        id: 'board-phone-runway',
        title: 'Pre-Meeting Cash Check',
        detail: 'Text Phil for exact unrestricted cash and runway minutes before committee calls.',
        icon: Landmark,
        ...C_FIN,
        staggerX: -12,
        rotateDeg: -1.1,
      },
      {
        id: 'board-phone-ratio',
        title: '1-Line 990 Expense Ratio',
        detail: 'Pull verified Form 990 Part IX numbers straight into board slides.',
        icon: FileSearch,
        ...C_GRT,
        staggerX: 16,
        rotateDeg: 0.9,
      },
      {
        id: 'board-phone-alerts',
        title: 'Covenant Exception Alerts',
        detail: 'Get flagged immediately if any restricted grant clause approaches a limit.',
        icon: BellRing,
        ...C_EVT,
        staggerX: -6,
        rotateDeg: -0.6,
      },
      {
        id: 'board-phone-audit',
        title: 'Audit Trail Verification',
        detail: 'Confirm every approval has a timestamped ED or Treasurer sign-off.',
        icon: ShieldCheck,
        ...C_VER,
        staggerX: 14,
        rotateDeg: 0.8,
      },
      {
        id: 'board-phone-donors',
        title: 'Major Gift Stewardship',
        detail: 'See top supporter renewals before making board thank-you calls.',
        icon: HeartHandshake,
        ...C_DNR,
        staggerX: -10,
        rotateDeg: -0.8,
      },
      {
        id: 'board-phone-votes',
        title: 'Consent Agenda Brief',
        detail: 'Ask Phil for a 3-bullet summary of items up for committee vote.',
        icon: CheckCircle2,
        ...C_PHL,
        staggerX: 10,
        rotateDeg: 0.6,
      },
    ],
  },
  foundations: EXTRA_FOCUS_BUNDLES.foundations,
  ...COMMUNITY_FOCUS_BUNDLES,
};
