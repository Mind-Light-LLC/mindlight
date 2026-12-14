/**
 * Canonical Six-Discipline Workspace Specification: palettes, DR-001 contrast-safe
 * CSS variables, authority tiers, relay destinations, and connected-record sync rules.
 */

import type { WorkspaceStakeholderKind } from './types';

export {
  DISCIPLINE_MOBILE_ACTIONS,
  type DisciplineMobileActionSpec,
} from './disciplineMobileActions';

export const DISCIPLINE_AUTHORITIES = ['auto', 'approve', 'human_only'] as const;
export type DisciplineAuthority = (typeof DISCIPLINE_AUTHORITIES)[number];

export const DISCIPLINE_AUTHORITY_LABELS: Readonly<
  Record<DisciplineAuthority, { short: string; detail: string }>
> = {
  auto: {
    short: 'Auto',
    detail: 'Live read, compute, or sync within organization bounds',
  },
  approve: {
    short: 'Approve',
    detail: 'Staged for explicit human review and sign-off before execution',
  },
  human_only: {
    short: 'Human-Only',
    detail: 'Fiduciary, money movement, publication, or legal attestation by a person only',
  },
};

export const RELAY_DESTINATION_KINDS = [
  'foundation',
  'board',
  'corporate',
  'nonprofit',
  'donor',
  'beneficiary',
  'public_site_grid',
] as const;
export type RelayDestinationKind = (typeof RELAY_DESTINATION_KINDS)[number];

export interface DisciplinePaletteSpec {
  readonly kind: WorkspaceStakeholderKind;
  readonly disciplineLabel: string;
  readonly specHex: string;
  readonly rgb: string;
  /** DR-001 contrast-safe ink/border hue on Morning light cards (>= 4.5:1). */
  readonly morningInk: string;
  /** Luminous spec hue for Evening dark surfaces and 3D Phil orb glow. */
  readonly eveningInk: string;
  /** Solid button fill with >= 4.5:1 white text contrast. */
  readonly buttonFill: string;
}

export const DISCIPLINE_PALETTE_SPECS: Readonly<
  Record<WorkspaceStakeholderKind, DisciplinePaletteSpec>
> = {
  nonprofit: {
    kind: 'nonprofit',
    disciplineLabel: 'Charities',
    specHex: '#ebc969',
    rgb: '235, 201, 105',
    morningInk: '#8b6518',
    eveningInk: '#ebc969',
    buttonFill: '#8b6518',
  },
  board: {
    kind: 'board',
    disciplineLabel: 'Board Members',
    specHex: '#6ee7b7',
    rgb: '110, 231, 183',
    morningInk: '#047857',
    eveningInk: '#6ee7b7',
    buttonFill: '#047857',
  },
  foundation: {
    kind: 'foundation',
    disciplineLabel: 'Foundations',
    specHex: '#c084fc',
    rgb: '192, 132, 252',
    morningInk: '#7e22ce',
    eveningInk: '#c084fc',
    buttonFill: '#7e22ce',
  },
  corporate: {
    kind: 'corporate',
    disciplineLabel: 'Corporate CSR',
    specHex: '#fb923c',
    rgb: '251, 146, 60',
    morningInk: '#c2410c',
    eveningInk: '#fb923c',
    buttonFill: '#c2410c',
  },
  donor: {
    kind: 'donor',
    disciplineLabel: 'Donors and Volunteers',
    specHex: '#7dd3fc',
    rgb: '125, 211, 252',
    morningInk: '#0369a1',
    eveningInk: '#7dd3fc',
    buttonFill: '#0369a1',
  },
  beneficiary: {
    kind: 'beneficiary',
    disciplineLabel: 'Beneficiaries',
    specHex: '#5eead4',
    rgb: '94, 234, 212',
    morningInk: '#0f766e',
    eveningInk: '#5eead4',
    buttonFill: '#0f766e',
  },
};

export function resolveDisciplineCssVars(
  kind: WorkspaceStakeholderKind,
  scene: 'morning' | 'evening' = 'morning',
): Record<string, string> {
  const spec = DISCIPLINE_PALETTE_SPECS[kind] ?? DISCIPLINE_PALETTE_SPECS.nonprofit;
  const isEvening = scene === 'evening';
  const ink = isEvening ? spec.eveningInk : spec.morningInk;
  const softAlpha = isEvening ? '0.16' : '0.15';
  return {
    '--wg-accent': ink,
    '--wg-accent-ink': ink,
    '--wg-accent-deep': spec.morningInk,
    '--wg-accent-soft': `rgba(${spec.rgb}, ${softAlpha})`,
    '--v8-accent': ink,
    '--v8-accent-soft': `rgba(${spec.rgb}, ${softAlpha})`,
    '--ml-workspace-accent': ink,
    '--ml-workspace-accent-ink': ink,
    '--ml-discipline-spec-hex': spec.specHex,
    '--ml-discipline-fill': spec.buttonFill,
  };
}

interface RoomAccentSpec {
  readonly morningInk: string;
  readonly eveningInk: string;
  readonly rgb: string;
}

const ROOM_ACCENT_PALETTE: Readonly<Record<string, RoomAccentSpec>> = {
  orange: { morningInk: '#c2410c', eveningInk: '#fb923c', rgb: '244, 112, 58' },
  green: { morningInk: '#15803d', eveningInk: '#4ade80', rgb: '34, 197, 94' },
  purple: { morningInk: '#7e22ce', eveningInk: '#c084fc', rgb: '155, 89, 182' },
  blue: { morningInk: '#1d4ed8', eveningInk: '#60a5fa', rgb: '37, 99, 235' },
  teal: { morningInk: '#0f766e', eveningInk: '#2dd4bf', rgb: '13, 148, 136' },
  rose: { morningInk: '#be185d', eveningInk: '#f472b6', rgb: '219, 39, 119' },
  indigo: { morningInk: '#4338ca', eveningInk: '#818cf8', rgb: '99, 102, 241' },
  cyan: { morningInk: '#0e7490', eveningInk: '#22d3ee', rgb: '8, 145, 178' },
};

const ROOM_KEY_TO_ACCENT: Readonly<Record<string, keyof typeof ROOM_ACCENT_PALETTE>> = {
  packets: 'orange',
  committees: 'orange',
  events: 'orange',
  'site-visits': 'orange',
  appointments: 'orange',
  financials: 'green',
  fiduciary: 'green',
  drawdowns: 'green',
  giving: 'green',
  'tax-receipts': 'green',
  grants: 'purple',
  'audit-review': 'purple',
  'fiduciary-log': 'purple',
  rfps: 'purple',
  'citation-trail': 'purple',
  'impact-proof': 'purple',
  reports: 'purple',
  grantees: 'blue',
  'wallet-pass': 'blue',
  programs: 'teal',
  pantry: 'teal',
  verification: 'teal',
  resolutions: 'teal',
  'compliance-standing': 'teal',
  vetting: 'teal',
  documents: 'teal',
  'impact-updates': 'teal',
  donors: 'rose',
  receipts: 'rose',
  team: 'indigo',
  volunteering: 'indigo',
  channels: 'cyan',
};

/**
 * Resolves per-room CSS accent variables inside `StakeholderWorkspaceSurface`
 * so each workspace tab renders its own quoted color (for example Committees
 * `packets` in orange) while keeping the stakeholder discipline dot intact.
 */
export function resolveRoomDisciplineCssVars(
  kind: WorkspaceStakeholderKind,
  roomKey: string | null | undefined,
  scene: 'morning' | 'evening' = 'morning',
): Record<string, string> {
  const base = resolveDisciplineCssVars(kind, scene);
  const normalized = (roomKey ?? '').split(':')[0]?.trim().toLowerCase() ?? '';
  const paletteKey = ROOM_KEY_TO_ACCENT[normalized];
  if (!paletteKey) return base;
  const spec = ROOM_ACCENT_PALETTE[paletteKey];
  const isEvening = scene === 'evening';
  const ink = isEvening ? spec.eveningInk : spec.morningInk;
  const softAlpha = isEvening ? '0.16' : '0.14';
  return {
    ...base,
    '--wg-accent': ink,
    '--wg-accent-ink': ink,
    '--wg-accent-deep': spec.morningInk,
    '--wg-accent-soft': `rgba(${spec.rgb}, ${softAlpha})`,
    '--v8-accent': ink,
    '--v8-accent-soft': `rgba(${spec.rgb}, ${softAlpha})`,
    '--ml-workspace-accent': ink,
    '--ml-workspace-accent-ink': ink,
    '--ml-discipline-fill': spec.morningInk,
  };
}

export interface RelayDestinationOption {
  readonly kind: RelayDestinationKind;
  readonly label: string;
  readonly authority: DisciplineAuthority;
  readonly redactionGuarantee: string;
}

export const RELAY_DESTINATION_OPTIONS: readonly RelayDestinationOption[] = [
  {
    kind: 'foundation',
    label: 'Send to Foundation (Grantee Room and Citation Trail)',
    authority: 'approve',
    redactionGuarantee:
      'Verified aggregates, drawdown ties, and signed PDFs only; zero client PII.',
  },
  {
    kind: 'board',
    label: 'Send to Board (Fiduciary Packet and Audit Log)',
    authority: 'approve',
    redactionGuarantee: 'FASB restricted vs unrestricted split and 990 ratios; zero survivor PII.',
  },
  {
    kind: 'corporate',
    label: 'Send to Corporate CSR (Matching Pool and Team Shifts)',
    authority: 'approve',
    redactionGuarantee: 'CA AB 488 standing, shift capacities, and verified 501(c)(3) receipts.',
  },
  {
    kind: 'nonprofit',
    label: 'Send to Partner Charity Workspace',
    authority: 'approve',
    redactionGuarantee: 'Scoped bilateral grant message with full audit provenance.',
  },
  {
    kind: 'donor',
    label: 'Send to Donor / Volunteer (Workspace + iMessage / Wallet)',
    authority: 'approve',
    redactionGuarantee: 'IRS Pub 1771 tax acknowledgment, VTO hours, and Wallet QR update.',
  },
  {
    kind: 'beneficiary',
    label: 'Send to Household Private Workspace (+ Express Pass)',
    authority: 'approve',
    redactionGuarantee: 'Strictly household-private RLS; DV/confidential pass lock enforced.',
  },
  {
    kind: 'public_site_grid',
    label: 'Post Bounded Grid Snapshot to Organization Site',
    authority: 'human_only',
    redactionGuarantee: 'Public by intent: allowlisted summary metrics only, revocable anytime.',
  },
];

export const CROSS_DISCIPLINE_SYNC_RULES: ReadonlyArray<{
  readonly route: string;
  readonly summary: string;
}> = [
  {
    route: 'Charity -> Board',
    summary:
      'Approved bills, reconciled cash, and Form 990 drafts flow into Board Overview and Immutable Audit Trail.',
  },
  {
    route: 'Charity -> Foundation',
    summary:
      'Verified program counts and grant-coded drawdowns update Foundation Portfolio and Citation Trail automatically.',
  },
  {
    route: 'Charity <-> Corporate',
    summary:
      'Published group shifts and 501(c)(3) standing feed Corporate CSR shift booking and 1:1 matching verification.',
  },
  {
    route: 'Charity <-> Donors/Volunteers',
    summary:
      'Claimed shifts and scanned Apple Wallet check-ins update rosters, VTO logs, and 48-hour tax receipts.',
  },
  {
    route: 'Charity <-> Beneficiaries',
    summary:
      'Approved pantry slots and utility credits update the private household workspace and Apple Wallet pass.',
  },
];
