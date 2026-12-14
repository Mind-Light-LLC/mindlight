/**
 * Shared visual identity vocabulary (icons, scene-safe accent colors, and semantic
 * name + nonprofit context inference) for custom workspaces across the v8 rail,
 * NewWorkspaceSheet live preview, right-click context menu, and custom workspace header.
 */
import type { CSSProperties } from 'react';
import {
  BookOpen,
  Brain,
  Briefcase,
  Building2,
  Calendar,
  ClipboardCheck,
  DollarSign,
  FileText,
  FolderKanban,
  Gavel,
  GraduationCap,
  HandHeart,
  Handshake,
  Heart,
  Home,
  Layers,
  LifeBuoy,
  Megaphone,
  Palette,
  ShieldCheck,
  ShoppingBasket,
  Sprout,
  Stethoscope,
  Users,
  Utensils,
  type LucideIcon,
} from 'lucide-react';

export interface WorkspaceColorOption {
  id: string;
  label: string;
  morningHex: string;
  eveningHex: string;
  badgeHex: string;
  deepHex: string;
  softAlpha: number;
}

export interface WorkspaceIconOption {
  id: string;
  label: string;
  Icon: LucideIcon;
}

const colorOpt = (
  id: string,
  label: string,
  morningHex: string,
  eveningHex: string,
  badgeHex: string,
  deepHex: string,
  softAlpha: number,
): WorkspaceColorOption => ({ id, label, morningHex, eveningHex, badgeHex, deepHex, softAlpha });

export const WORKSPACE_COLOR_OPTIONS: readonly WorkspaceColorOption[] = [
  colorOpt('cases', 'Case Blue', '#2563eb', '#60a5fa', '#1d4ed8', '#1e3a8a', 0.12),
  colorOpt('programs', 'Program Teal', '#0d9488', '#2dd4bf', '#0f766e', '#134e4a', 0.13),
  colorOpt('finances', 'Finance Green', '#22c55e', '#4ade80', '#15803d', '#064e3b', 0.13),
  colorOpt('grants', 'Grant Purple', '#9b59b6', '#c084fc', '#7e22ce', '#4a235a', 0.13),
  colorOpt('donors', 'Donor Rose', '#db2777', '#f472b6', '#be185d', '#831843', 0.11),
  colorOpt('events', 'Event Ember', '#f4703a', '#fb923c', '#c2410c', '#7c2d12', 0.12),
  colorOpt('team', 'Team Indigo', '#6366f1', '#818cf8', '#4338ca', '#312e81', 0.12),
  colorOpt('cyan', 'Civic Cyan', '#0891b2', '#22d3ee', '#0e7490', '#164e63', 0.12),
  colorOpt('emerald', 'Garden Emerald', '#059669', '#34d399', '#047857', '#064e3b', 0.13),
  colorOpt('gold', 'Warm Amber', '#d97706', '#fbbf24', '#b45309', '#78350f', 0.12),
];

export const WORKSPACE_ICON_OPTIONS: readonly WorkspaceIconOption[] = [
  { id: 'cases', label: 'Case management', Icon: FolderKanban },
  { id: 'intake', label: 'Intake and triage', Icon: ClipboardCheck },
  { id: 'pantry', label: 'Pantry and goods', Icon: ShoppingBasket },
  { id: 'meals', label: 'Meals and nutrition', Icon: Utensils },
  { id: 'housing', label: 'Housing and shelter', Icon: Home },
  { id: 'grants', label: 'Grants and proposals', Icon: FileText },
  { id: 'audit', label: 'Compliance and audit', Icon: ShieldCheck },
  { id: 'donors', label: 'Donors and giving', Icon: Heart },
  { id: 'finances', label: 'Budgets and cash', Icon: DollarSign },
  { id: 'events', label: 'Events and galas', Icon: Calendar },
  { id: 'campaigns', label: 'Campaigns and outreach', Icon: Megaphone },
  { id: 'health', label: 'Health and clinic', Icon: Stethoscope },
  { id: 'mental-health', label: 'Counseling and care', Icon: Brain },
  { id: 'youth', label: 'Youth and families', Icon: Users },
  { id: 'college', label: 'Education and scholars', Icon: GraduationCap },
  { id: 'school', label: 'Literacy and tutoring', Icon: BookOpen },
  { id: 'mentoring', label: 'Mentoring and partners', Icon: Handshake },
  { id: 'workforce', label: 'Workforce and jobs', Icon: Briefcase },
  { id: 'legal', label: 'Legal aid', Icon: Gavel },
  { id: 'seniors', label: 'Seniors and support', Icon: HandHeart },
  { id: 'environment', label: 'Environment and gardens', Icon: Sprout },
  { id: 'arts', label: 'Arts and culture', Icon: Palette },
  { id: 'disaster', label: 'Emergency relief', Icon: LifeBuoy },
  { id: 'community', label: 'Community hub', Icon: Building2 },
  { id: 'general', label: 'General workspace', Icon: Layers },
];

const COLOR_BY_ID: Readonly<Record<string, WorkspaceColorOption>> = Object.fromEntries(
  WORKSPACE_COLOR_OPTIONS.map((c) => [c.id, c]),
);
const ICON_BY_ID: Readonly<Record<string, WorkspaceIconOption>> = Object.fromEntries(
  WORKSPACE_ICON_OPTIONS.map((i) => [i.id, i]),
);

const SEMANTIC_RULES: ReadonlyArray<readonly [RegExp, string, string]> = [
  [
    /\b(case|cases|caseload|social[\s-]?work|client|resident|household|care[\s-]?plan)\b/i,
    'cases',
    'cases',
  ],
  [/\b(intake|triage|referral|screen|waitlist|eligib|enroll)\b/i, 'intake', 'cases'],
  [
    /\b(pantry|grocer|basket|food[\s-]?bank|clothing|closet|diaper|supply|supplies)\b/i,
    'pantry',
    'emerald',
  ],
  [/\b(meal|meals|kitchen|hunger|nutrition|lunch|dinner|breakfast|feed)\b/i, 'meals', 'emerald'],
  [/\b(housing|shelter|homeless|eviction|rent|tenant|transitional|bed|beds)\b/i, 'housing', 'cyan'],
  [
    /\b(audit|compliance|verif|990|irs|policy|governance|board[\s-]?packet|attest)\b/i,
    'audit',
    'grants',
  ],
  [/\b(grant|grants|funder|foundation|proposal|rfp|award|obligation|loi)\b/i, 'grants', 'grants'],
  [
    /\b(donor|donors|philanthrop|major[\s-]?gift|steward|pledge|giving|benefactor)\b/i,
    'donors',
    'donors',
  ],
  [
    /\b(financ|budget|cash|runway|payroll|expense|accounting|treasur|ledger|disburse)\b/i,
    'finances',
    'finances',
  ],
  [
    /\b(event|events|gala|auction|benefit|luncheon|ticket|summit|conference|festival)\b/i,
    'events',
    'events',
  ],
  [
    /\b(campaign|appeal|advocacy|civic|outreach|comms|newsletter|press|media)\b/i,
    'campaigns',
    'cases',
  ],
  [/\b(mental|counsel|therap|behavioral|trauma|crisis|wellness)\b/i, 'mental-health', 'team'],
  [/\b(health|clinic|medical|dental|patient|nurse|nursing|hospital)\b/i, 'health', 'programs'],
  [/\b(college|scholar|university|fellow|graduat|degree)\b/i, 'college', 'gold'],
  [
    /\b(school|tutor|literacy|reading|book|classroom|curriculum|stem|after[\s-]?school)\b/i,
    'school',
    'gold',
  ],
  [/\b(mentor|partner|coalition|alliance|network)\b/i, 'mentoring', 'team'],
  [/\b(youth|teen|kid|children|family|families|volunteer|staff|team|roster)\b/i, 'youth', 'team'],
  [/\b(job|jobs|workforce|career|employ|apprentice|training)\b/i, 'workforce', 'cyan'],
  [/\b(legal|justice|court|immigration|rights|attorney)\b/i, 'legal', 'grants'],
  [/\b(senior|elder|aging|caregiv|hospice)\b/i, 'seniors', 'donors'],
  [
    /\b(garden|climate|environment|tree|park|conserv|farm|water|green)\b/i,
    'environment',
    'emerald',
  ],
  [/\b(art|arts|music|theater|theatre|museum|studio|cultur|creative|film)\b/i, 'arts', 'events'],
  [/\b(disaster|emergency|relief|rescue|safety|rapid[\s-]?response)\b/i, 'disaster', 'events'],
  [/\b(community|hub|center|centre|neighborhood|place|chapter)\b/i, 'community', 'programs'],
];

function fnv1a(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash;
}

export function workspaceColorById(id: string | null | undefined): WorkspaceColorOption {
  return typeof id === 'string' && id.trim() in COLOR_BY_ID
    ? COLOR_BY_ID[id.trim()]
    : COLOR_BY_ID.programs;
}

export function workspaceIconById(id: string | null | undefined): WorkspaceIconOption {
  return typeof id === 'string' && id.trim() in ICON_BY_ID
    ? ICON_BY_ID[id.trim()]
    : ICON_BY_ID.general;
}

export interface InferWorkspaceIdentityInput {
  name: string;
  orgName?: string | null;
  orgMission?: string | null;
  orgCategory?: string | null;
}

export interface ResolvedWorkspaceIdentity {
  iconId: string;
  colorId: string;
  Icon: LucideIcon;
  color: WorkspaceColorOption;
}

export function inferWorkspaceVisualIdentity(
  input: InferWorkspaceIdentityInput,
  overrides?: { iconId?: string | null; colorId?: string | null },
): ResolvedWorkspaceIdentity {
  const trimmedName = input.name.trim();
  const nameHit = trimmedName ? SEMANTIC_RULES.find(([re]) => re.test(trimmedName)) : undefined;
  let matchedIconId = nameHit?.[1] ?? null;
  const matchedColorId = nameHit?.[2] ?? null;

  if (!matchedIconId) {
    const orgContext = [input.orgCategory, input.orgMission, input.orgName]
      .filter((part): part is string => typeof part === 'string' && part.trim().length > 0)
      .join(' ');
    const orgHit = orgContext ? SEMANTIC_RULES.find(([re]) => re.test(orgContext)) : undefined;
    matchedIconId = orgHit?.[1] ?? null;
  }

  const fallbackColor =
    trimmedName.length > 0
      ? WORKSPACE_COLOR_OPTIONS[fnv1a(trimmedName.toLowerCase()) % WORKSPACE_COLOR_OPTIONS.length]
          .id
      : 'cases';

  const finalIconId =
    (overrides?.iconId && overrides.iconId.trim() in ICON_BY_ID ? overrides.iconId.trim() : null) ??
    matchedIconId ??
    'cases';
  const finalColorId =
    (overrides?.colorId && overrides.colorId.trim() in COLOR_BY_ID
      ? overrides.colorId.trim()
      : null) ??
    matchedColorId ??
    fallbackColor;

  const iconOpt = workspaceIconById(finalIconId);
  const colorOpt = workspaceColorById(finalColorId);
  return { iconId: iconOpt.id, colorId: colorOpt.id, Icon: iconOpt.Icon, color: colorOpt };
}

export function customWorkspaceRailVars(
  colorId: string | null | undefined,
  evening: boolean,
): CSSProperties {
  const c = workspaceColorById(colorId);
  return {
    '--v8r-accent': evening ? c.eveningHex : c.morningHex,
    '--v8r-accent-deep': evening ? c.eveningHex : c.badgeHex,
    '--v8r-badge-bg': evening ? c.eveningHex : c.badgeHex,
    '--v8r-badge-ink': evening ? '#09090b' : '#ffffff',
  } as CSSProperties;
}

export function customWorkspacePageVars(
  colorId: string | null | undefined,
  evening: boolean,
): CSSProperties {
  const c = workspaceColorById(colorId);
  const accent = evening ? c.eveningHex : c.morningHex;
  const ink = evening ? c.eveningHex : c.badgeHex;
  const deep = evening ? c.eveningHex : c.deepHex;
  const soft = `color-mix(in srgb, ${accent} ${Math.round(c.softAlpha * 100)}%, transparent)`;
  return {
    '--cw-page-accent': accent,
    '--cw-page-accent-ink': ink,
    '--cw-page-accent-deep': deep,
    '--cw-page-accent-soft': soft,
    '--wg-accent': accent,
    '--wg-accent-ink': ink,
    '--wg-accent-deep': deep,
    '--wg-accent-soft': soft,
    '--ml-workspace-accent': accent,
    '--ml-workspace-accent-ink': ink,
  } as CSSProperties;
}

const STARTER_PREVIEW_RULES: ReadonlyArray<readonly [RegExp, readonly string[]]> = [
  [
    /\b(case|cases|caseload|intake|triage|referral|client|resident|household|social[\s-]?work|eligib)\b/i,
    ['Sign-ups to place', 'People enrolled', 'Waitlist', 'People'],
  ],
  [
    /\b(food|meal|pantry|grocer|hunger|nutrition|kitchen|shelter|housing|homeless|eviction|relief|disaster)\b/i,
    ['People enrolled', 'Sign-ups to place', 'Waitlist', 'Program budgets'],
  ],
  [
    /\b(grant|grants|funder|foundation|proposal|rfp|award|obligation|audit|compliance|verif|990|report|board)\b/i,
    ['Deadlines', 'Funder reports', 'Funded through', 'Program budgets'],
  ],
  [
    /\b(donor|donors|steward|major[\s-]?gift|giving|campaign|appeal|gala|event|outreach|comms|story|stories)\b/i,
    ['Today', 'Stories', 'Funded through', 'People enrolled'],
  ],
  [
    /\b(financ|budget|cash|runway|payroll|expense|accounting|treasur|ledger|disburse)\b/i,
    ['Cash on hand', 'Program budgets', 'Funded through', 'Funder reports'],
  ],
  [
    /\b(staff|team|volunteer|mentor|youth|school|tutor|college|educat|clinic|health|mental|counsel|art|garden|workforce|job)\b/i,
    ['People enrolled', 'People', 'Programs', 'Program budgets'],
  ],
];

export function previewStarterWidgetTitles(input: InferWorkspaceIdentityInput): readonly string[] {
  const trimmedName = input.name.trim();
  const byName = trimmedName
    ? STARTER_PREVIEW_RULES.find(([re]) => re.test(trimmedName))
    : undefined;
  if (byName) return byName[1];
  const orgSignals = [input.orgCategory, input.orgMission, input.orgName]
    .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
    .join(' ');
  const byOrg = orgSignals ? STARTER_PREVIEW_RULES.find(([re]) => re.test(orgSignals)) : undefined;
  return byOrg?.[1] ?? ['People enrolled', 'Programs', 'Program budgets', 'Funded through'];
}
