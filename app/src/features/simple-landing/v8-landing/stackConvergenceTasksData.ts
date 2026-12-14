import {
  Award,
  Briefcase,
  Building2,
  HeartHandshake,
  Palette,
  PawPrint,
  Stethoscope,
  Utensils,
} from 'lucide-react';
import type { OrgStackPresetId } from './ecosystemBentoData';

export type WorkflowLaneId = 'donors' | 'grants' | 'programs' | 'finances' | 'community';

export interface TaskSummaryChip {
  id: string;
  laneId: WorkflowLaneId;
  label: string;
  accent: string;
  accentBg: string;
  col: 0 | 1;
  topPct: number;
  shiftX: number;
  delay: number;
}

export const ORG_TAB_META: Record<
  OrgStackPresetId,
  { accent: string; softBg: string; border: string; icon: typeof Utensils }
> = {
  foodbank: {
    accent: '#15803d',
    softBg: '#eef8f1',
    border: 'rgba(21, 128, 61, 0.34)',
    icon: Utensils,
  },
  youth: {
    accent: '#2563eb',
    softBg: '#eff6ff',
    border: 'rgba(37, 99, 235, 0.34)',
    icon: HeartHandshake,
  },
  foundation: {
    accent: '#6d28d9',
    softBg: '#f5f1ff',
    border: 'rgba(109, 40, 217, 0.34)',
    icon: Award,
  },
  corporate: {
    accent: '#b45309',
    softBg: '#fef6e7',
    border: 'rgba(180, 83, 9, 0.34)',
    icon: Briefcase,
  },
  animal: {
    accent: '#be185d',
    softBg: '#fdf2f7',
    border: 'rgba(190, 24, 93, 0.34)',
    icon: PawPrint,
  },
  housing: {
    accent: '#4338ca',
    softBg: '#eef2ff',
    border: 'rgba(67, 56, 202, 0.34)',
    icon: Building2,
  },
  arts: { accent: '#a16207', softBg: '#fef9e7', border: 'rgba(161, 98, 7, 0.34)', icon: Palette },
  clinic: {
    accent: '#047857',
    softBg: '#ecfdf5',
    border: 'rgba(4, 120, 87, 0.34)',
    icon: Stethoscope,
  },
};

export const GLASS_WIRE_COLORS: Record<
  WorkflowLaneId,
  { glow: string; mid: string; beam: string }
> = {
  donors: { glow: '#f43f5e', mid: '#e11d74', beam: '#fb7185' },
  grants: { glow: '#8b5cf6', mid: '#7c3aed', beam: '#a78bfa' },
  programs: { glow: '#3b82f6', mid: '#2563eb', beam: '#60a5fa' },
  finances: { glow: '#10b981', mid: '#15803d', beam: '#34d399' },
  community: { glow: '#f59e0b', mid: '#d97706', beam: '#fbbf24' },
};

export const LANE_SHORT_LABELS: Record<WorkflowLaneId, string> = {
  donors: 'Fundraising & CRM',
  grants: 'Grants & Portals',
  programs: 'Programs & Care',
  finances: 'Banking & Ledger',
  community: 'Events & Outreach',
};

export const LEFT_Y: Record<WorkflowLaneId, number> = {
  donors: 38,
  grants: 109,
  programs: 180,
  finances: 251,
  community: 322,
};

export function buildOutgoingBranch(chip: TaskSummaryChip): { endX: number; endY: number } {
  const endY = Math.round((chip.topPct / 100) * 348 + 18);
  const endX =
    chip.col === 0 ? 234 + Math.round(chip.shiftX * 0.7) : 454 + Math.round(chip.shiftX * 0.7);
  return { endX, endY };
}

const C = {
  donors: { accent: '#be185d', accentBg: '#fdf2f7' },
  grants: { accent: '#6d28d9', accentBg: '#f5f1ff' },
  programs: { accent: '#2563eb', accentBg: '#eff6ff' },
  finances: { accent: '#15803d', accentBg: '#eef8f1' },
  community: { accent: '#c2410c', accentBg: '#fff5ed' },
} as const;

function chip(
  id: string,
  laneId: WorkflowLaneId,
  label: string,
  col: 0 | 1,
  topPct: number,
  shiftX: number,
  delay: number,
): TaskSummaryChip {
  return { id, laneId, label, ...C[laneId], col, topPct, shiftX, delay };
}

export const ORG_TASK_POOLS: Record<OrgStackPresetId, readonly TaskSummaryChip[]> = {
  foodbank: [
    chip('fb1', 'donors', 'Donor thank-yous', 0, 3, 4, 0.03),
    chip('fb2', 'grants', 'CalRecycle grant', 1, 7, 6, 0.08),
    chip('fb3', 'programs', 'Saturday meal routes', 0, 22, 16, 0.13),
    chip('fb4', 'finances', 'Pantry Class 02', 1, 27, 0, 0.18),
    chip('fb5', 'community', 'Volunteer passes', 0, 42, 4, 0.23),
    chip('fb6', 'programs', '142 family boxes', 1, 47, 14, 0.28),
    chip('fb7', 'finances', 'Form 990 tie-out', 0, 63, 18, 0.33),
    chip('fb8', 'donors', '501(c)(3) receipts', 1, 67, 4, 0.38),
    chip('fb9', 'grants', '19 grant citations', 0, 83, 6, 0.43),
    chip('fb10', 'community', 'Shift reminders', 1, 86, 12, 0.48),
    chip('fb11', 'programs', 'Cold storage log', 0, 24, 6, 0.14),
    chip('fb12', 'donors', 'Year-end goal 82%', 1, 48, 4, 0.26),
    chip('fb13', 'finances', 'Restricted 12% cap', 0, 82, 16, 0.38),
  ],
  youth: [
    chip('yt1', 'donors', 'Monthly receipts', 0, 4, 10, 0.03),
    chip('yt2', 'programs', 'After-school intake', 1, 8, 4, 0.08),
    chip('yt3', 'grants', 'State renewal draft', 0, 23, 2, 0.13),
    chip('yt4', 'finances', 'Youth payroll split', 1, 28, 12, 0.18),
    chip('yt5', 'community', 'Parent pickup texts', 0, 43, 16, 0.23),
    chip('yt6', 'programs', 'Reading Lab roster', 1, 48, 2, 0.28),
    chip('yt7', 'grants', 'Outcome citations', 0, 64, 6, 0.33),
    chip('yt8', 'finances', 'Board runway brief', 1, 68, 14, 0.38),
    chip('yt9', 'community', 'Tutor shift passes', 0, 84, 14, 0.43),
    chip('yt10', 'donors', 'Annual appeal draft', 1, 87, 4, 0.48),
    chip('yt11', 'programs', '214 youth enrolled', 0, 25, 14, 0.14),
    chip('yt12', 'grants', 'ED grant sign-off', 1, 49, 10, 0.26),
    chip('yt13', 'finances', 'QuickBooks sync', 0, 82, 4, 0.38),
  ],
  foundation: [
    chip('fn1', 'grants', 'RFP letter scoring', 0, 3, 6, 0.03),
    chip('fn2', 'donors', 'Co-funder deck', 1, 7, 12, 0.08),
    chip('fn3', 'programs', 'Grantee milestones', 0, 22, 18, 0.13),
    chip('fn4', 'finances', 'Q4 tranche wire', 1, 27, 2, 0.18),
    chip('fn5', 'community', 'Board officer alerts', 0, 42, 4, 0.23),
    chip('fn6', 'grants', 'IRS standing check', 1, 47, 12, 0.28),
    chip('fn7', 'programs', 'Site-visit briefs', 0, 63, 14, 0.33),
    chip('fn8', 'finances', 'Payout schedule', 1, 68, 4, 0.38),
    chip('fn9', 'grants', 'Committee docket', 0, 83, 6, 0.43),
    chip('fn10', 'donors', '14 grantee rooms', 1, 86, 12, 0.48),
    chip('fn11', 'finances', 'Sage Intacct sync', 0, 24, 6, 0.14),
    chip('fn12', 'programs', '91% impact proof', 1, 48, 4, 0.26),
    chip('fn13', 'community', 'Trustee packet', 0, 82, 16, 0.38),
  ],
  corporate: [
    chip('cp1', 'donors', 'Gift match pool', 0, 3, 8, 0.03),
    chip('cp2', 'grants', 'Charity vetting', 1, 8, 4, 0.08),
    chip('cp3', 'programs', 'Team VTO holds', 0, 23, 2, 0.13),
    chip('cp4', 'finances', 'Match audit ledger', 1, 28, 12, 0.18),
    chip('cp5', 'community', 'Shift reminders', 0, 43, 16, 0.23),
    chip('cp6', 'programs', 'Digital waivers', 1, 48, 2, 0.28),
    chip('cp7', 'finances', 'ESG impact packet', 0, 64, 6, 0.33),
    chip('cp8', 'community', 'Wallet shift passes', 1, 68, 12, 0.38),
    chip('cp9', 'donors', 'Payroll gift sync', 0, 84, 14, 0.43),
    chip('cp10', 'grants', 'IRS Pub 78 check', 1, 87, 4, 0.48),
    chip('cp11', 'programs', '94% staff RSVPed', 0, 24, 14, 0.14),
    chip('cp12', 'finances', '$65.5K YTD matched', 1, 49, 10, 0.26),
    chip('cp13', 'donors', '1:1 match rules', 0, 82, 4, 0.38),
  ],
  animal: [
    chip('an1', 'donors', 'Sponsor thank-yous', 0, 3, 4, 0.03),
    chip('an2', 'grants', 'Vet care grant', 1, 7, 10, 0.08),
    chip('an3', 'programs', 'Foster intake logs', 0, 22, 14, 0.13),
    chip('an4', 'finances', 'Clinic bill tie-out', 1, 27, 2, 0.18),
    chip('an5', 'community', 'Adoption passes', 0, 42, 4, 0.23),
    chip('an6', 'programs', 'Kennel shift roster', 1, 47, 12, 0.28),
    chip('an7', 'donors', 'Emergency appeals', 0, 63, 16, 0.33),
    chip('an8', 'finances', 'Supply budget log', 1, 68, 4, 0.38),
    chip('an9', 'community', 'Foster text updates', 0, 83, 6, 0.43),
    chip('an10', 'grants', 'Shelter renewal', 1, 86, 12, 0.48),
    chip('an11', 'programs', 'Vaccine schedule', 0, 24, 4, 0.14),
    chip('an12', 'donors', 'Monthly sponsors', 1, 48, 4, 0.26),
    chip('an13', 'finances', 'Class 03 vet fund', 0, 82, 14, 0.38),
  ],
  housing: [
    chip('hs1', 'grants', 'HUD renewal packet', 0, 3, 10, 0.03),
    chip('hs2', 'programs', 'Private casework', 1, 8, 4, 0.08),
    chip('hs3', 'finances', 'Rental aid ledger', 0, 23, 2, 0.13),
    chip('hs4', 'community', 'Shelter bed alerts', 1, 28, 12, 0.18),
    chip('hs5', 'donors', 'Winter fund appeal', 0, 43, 14, 0.23),
    chip('hs6', 'programs', 'Caseworker notes', 1, 48, 2, 0.28),
    chip('hs7', 'finances', 'Voucher tie-outs', 0, 64, 6, 0.33),
    chip('hs8', 'grants', 'County audit pack', 1, 68, 12, 0.38),
    chip('hs9', 'community', 'Family check-ins', 0, 84, 14, 0.43),
    chip('hs10', 'donors', '501(c)(3) receipts', 1, 87, 4, 0.48),
    chip('hs11', 'programs', 'Zero-PII intake', 0, 25, 14, 0.14),
    chip('hs12', 'grants', 'City grant draw', 1, 49, 10, 0.26),
    chip('hs13', 'finances', 'Operating runway', 0, 82, 4, 0.38),
  ],
  arts: [
    chip('ar1', 'donors', 'Member renewals', 0, 4, 6, 0.03),
    chip('ar2', 'grants', 'NEA exhibition grant', 1, 8, 8, 0.08),
    chip('ar3', 'programs', 'Youth studio roster', 0, 23, 16, 0.13),
    chip('ar4', 'finances', 'Ticket & gift tie-out', 1, 28, 2, 0.18),
    chip('ar5', 'community', 'Opening night passes', 0, 43, 4, 0.23),
    chip('ar6', 'donors', 'Patron gala invites', 1, 48, 12, 0.28),
    chip('ar7', 'programs', 'Docent shifts', 0, 64, 14, 0.33),
    chip('ar8', 'finances', 'Endowment ledger', 1, 68, 4, 0.38),
    chip('ar9', 'grants', 'Arts council report', 0, 84, 6, 0.43),
    chip('ar10', 'community', 'Member texts', 1, 87, 12, 0.48),
    chip('ar11', 'programs', 'Workshop attendance', 0, 24, 4, 0.14),
    chip('ar12', 'donors', 'Sponsor tiers', 1, 49, 4, 0.26),
    chip('ar13', 'finances', 'Form 990 prep', 0, 82, 16, 0.38),
  ],
  clinic: [
    chip('cl1', 'donors', 'Health fund receipts', 0, 3, 8, 0.03),
    chip('cl2', 'grants', 'County health report', 1, 8, 4, 0.08),
    chip('cl3', 'programs', 'Mobile clinic routes', 0, 23, 2, 0.13),
    chip('cl4', 'finances', 'Restricted supplies', 1, 28, 12, 0.18),
    chip('cl5', 'community', 'Appointment texts', 0, 43, 16, 0.23),
    chip('cl6', 'programs', 'Private intake log', 1, 48, 2, 0.28),
    chip('cl7', 'grants', 'Clinic grant renewal', 0, 64, 6, 0.33),
    chip('cl8', 'finances', 'Board audit brief', 1, 68, 10, 0.38),
    chip('cl9', 'community', 'Nurse shift passes', 0, 84, 14, 0.43),
    chip('cl10', 'donors', 'Donor thank-yous', 1, 87, 4, 0.48),
    chip('cl11', 'programs', 'Screening counts', 0, 24, 14, 0.14),
    chip('cl12', 'grants', 'Compliance check', 1, 49, 10, 0.26),
    chip('cl13', 'finances', 'Payroll class split', 0, 82, 4, 0.38),
  ],
};
