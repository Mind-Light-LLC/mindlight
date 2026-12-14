/**
 * Cross-workspace setup descriptors and workspace-grounded derivations for the Side Portal.
 * Replaces static demo numbers and anonymous donor placeholders with org-proportional
 * milestones, real donor giving history, and named leadership sign-off. No em dashes.
 */
import type {
  SidePortalSetupField,
  SidePortalSetupKind,
  SidePortalSetupPreview,
  SidePortalSetupSpec,
} from './sidePortalTypes';

export interface VerifiedSetupDonor {
  name: string;
  firstName: string;
  email: string;
  totalGiven: number;
  giftCount: number;
  campaigns: string[];
}
export type SidePortalWorkspaceSetupContext = {
  orgName?: string | null;
  annualBudget?: number | null;
  currentGoalBaseline?: number;
  donations?: readonly unknown[];
  team?: readonly unknown[];
  rsvpCount?: number;
  volunteerCount?: number;
  signerName?: string | null;
  signerRole?: string | null;
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RAW_CATALOG = [
  'goal|Goal Setting|Workspace Goal Setup|Goals|#15803d||Writes to: Workspace Goals (useGoals)|Confirm & Set Workspace Goal|goalCategory~Goal Category~Grants & Gifts ($)^Donor Retention (%)^Participants Reached~0;targetAmount~Target Milestone~$50,000^$100,000^$250,000~1;horizon~Target Date & Cadence~2027-03-31 · Weekly^2027-06-30 · Monthly~0',
  'grant|Stage Grant|Grant Setup & LOI Packet|Grants|#7e22ce|grant-save|Stages in: Grants > Tracked Applications|Approve & Stage Grant Packet|requestedAmount~Year 1 Requested Award~$25,000^$50,000^$100,000~1;signerRole~Named Sign-off Officer~Executive Director^Board Chair^Board Treasurer~0',
  'donor_email|Donor Email|Donor Stewardship Email Setup|Donors|#e11d48|communication-draft|Outward send via mindlight.studio (approval gated)|Approve & Queue Donor Email|segment~Directed Recipient or Verified Segment~Recent Unthanked Donors^Recurring Supporters^All Verified Donors~0;schedule~Delivery Schedule~Hold in Drafts^Morning Queue (9:00 AM)~1',
  'program|Program Setup|Program Cohort Setup|Programs|#0f766e|program-create|Stages in: Programs > Active Cohorts|Approve & Create Program|capacity~Cohort Participant Capacity~25 Participants^50 Participants^100 Participants~1;languages~Intake Languages~English + Spanish^English Only~0',
  'campaign|Campaign|Fundraising Campaign Setup|Campaigns|#2563eb|campaign-create|Publishes on: mindlight.studio campaign page|Approve & Stage Campaign|campaignGoal~Public Thermometer Goal~$10,000^$25,000^$50,000~1;tiers~Suggested Gift Tiers~$25 / $50 / $100^$50 / $150 / $500~0',
  'event|Sample Event|Sample Event Preview & Publish|Events|#0284c7|event-create|Outward target: mindlight.studio public RSVP page|Approve & Push Event to Users|rsvpCap~Public RSVP Capacity~40 Attendees^75 Attendees^Open RSVP~1;reminders~Attendee Reminders~Email + SMS (EN/ES)^Email Only~0',
] as const;

export const SIDE_PORTAL_SETUP_CATALOG = Object.fromEntries(
  RAW_CATALOG.map((row) => {
    const p = row.split('|');
    const fields: SidePortalSetupField[] = p[8].split(';').map((chunk) => {
      const [key, label, choices, def] = chunk.split('~');
      return { key, label, choices: choices.split('^'), defaultIndex: Number(def || 0) };
    });
    const spec: SidePortalSetupSpec = {
      kind: p[0] as SidePortalSetupKind,
      shortLabel: p[1],
      title: p[2],
      domainLabel: p[3],
      accentHex: p[4],
      actionName: p[5] || null,
      destinationLabel: p[6],
      confirmLabel: p[7],
      fields,
    };
    return [p[0], spec];
  }),
) as Record<SidePortalSetupKind, SidePortalSetupSpec>;

const asRec = (v: unknown): Record<string, unknown> | null =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const fmtUsd = (n: number): string => `$${Math.round(n).toLocaleString('en-US')}`;
const niceUsd = (raw: number, floor: number): string => {
  const safe = Math.max(floor, raw);
  const step = safe >= 100_000 ? 25_000 : safe >= 25_000 ? 5_000 : 1_000;
  return fmtUsd(Math.ceil(safe / step) * step);
};

export function extractVerifiedWorkspaceDonors(
  donations?: readonly unknown[],
): VerifiedSetupDonor[] {
  if (!Array.isArray(donations)) return [];
  const byEmail = new Map<string, VerifiedSetupDonor>();
  for (const raw of donations) {
    const d = asRec(raw);
    const email = str(d?.donor_email) || str(d?.email);
    if (!d || !EMAIL_RE.test(email)) continue;
    const key = email.toLowerCase();
    const name =
      str(d.donor_name) || str(d.funder_name) || str(d.name) || email.split('@')[0] || 'Supporter';
    const amt = Number.isFinite(Number(d.amount)) ? Math.max(0, Number(d.amount)) : 0;
    const camp = str(d.campaign);
    const cur = byEmail.get(key);
    if (cur) {
      cur.totalGiven += amt;
      cur.giftCount += 1;
      if (camp && !cur.campaigns.includes(camp)) cur.campaigns.push(camp);
    } else {
      byEmail.set(key, {
        name,
        firstName: name.split(/\s+/)[0] || 'Friend',
        email,
        totalGiven: amt,
        giftCount: 1,
        campaigns: camp ? [camp] : [],
      });
    }
  }
  return Array.from(byEmail.values()).sort((a, b) => b.totalGiven - a.totalGiven);
}

export function selectSetupTargetDonors(
  segmentRaw: string | undefined,
  donors: readonly VerifiedSetupDonor[],
) {
  if (donors.length === 0) return [];
  const label = str(segmentRaw);
  const direct = donors.find((d) => label.includes(d.email));
  if (direct) return [direct];
  const rec = /recurring/i.test(label) ? donors.filter((d) => d.giftCount > 1) : [];
  return rec.length > 0 ? rec : [...donors];
}

function extractNamedOfficers(ctx?: SidePortalWorkspaceSetupContext): string[] {
  const out = str(ctx?.signerName)
    ? [`${str(ctx?.signerName)} (${str(ctx?.signerRole) || 'Executive Director'})`]
    : [];
  for (const raw of ctx?.team ?? []) {
    const m = asRec(raw);
    const name = str(m?.full_name) || str(m?.name) || str(asRec(m?.profiles)?.full_name);
    const role = str(m?.role).replace(/_/g, ' ');
    const label = name ? (role ? `${name} (${role})` : name) : '';
    if (label && !out.includes(label)) out.push(label);
    if (out.length >= 3) break;
  }
  return out;
}

const patchField = (
  base: SidePortalSetupSpec,
  key: string,
  choices: readonly string[],
  idx?: number,
): SidePortalSetupSpec => ({
  ...base,
  fields: base.fields.map((fl) =>
    fl.key === key ? { ...fl, choices, ...(idx !== undefined ? { defaultIndex: idx } : {}) } : fl,
  ),
});

export function resolveWorkspaceSetupSpec(
  kind: SidePortalSetupKind,
  ctx?: SidePortalWorkspaceSetupContext,
): SidePortalSetupSpec {
  const base = SIDE_PORTAL_SETUP_CATALOG[kind];
  if (!ctx) return base;
  const donors = extractVerifiedWorkspaceDonors(ctx.donations);
  const giving = donors.reduce((s, d) => s + d.totalGiven, 0);
  const b = ctx.currentGoalBaseline ?? 0;
  const scale = Math.max(ctx.annualBudget ?? 0, b, giving);

  if (kind === 'goal' && b > 0)
    return patchField(
      base,
      'targetAmount',
      [1.25, 1.5, 2].map((m, i) => niceUsd(b * m, [25_000, 50_000, 100_000][i])),
    );
  if (kind === 'grant') {
    const awards =
      scale >= 100_000
        ? [0.1, 0.2, 0.35].map((m, i) => niceUsd(scale * m, [15_000, 30_000, 60_000][i]))
        : base.fields[0].choices;
    const off = extractNamedOfficers(ctx);
    const signers =
      off.length >= 2
        ? off.slice(0, 3)
        : off.length === 1
          ? [off[0], 'Board Chair', 'Board Treasurer']
          : base.fields[1].choices;
    return patchField(patchField(base, 'requestedAmount', awards), 'signerRole', signers, 0);
  }
  if (kind === 'donor_email' && donors.length > 0) {
    const rec = donors.filter((d) => d.giftCount > 1).length;
    const grp =
      rec > 0 ? `Recurring Supporters (${rec})` : `All Verified Donors (${donors.length})`;
    return patchField(
      base,
      'segment',
      [...donors.slice(0, 2).map((d) => `${d.name} (${d.email})`), grp],
      0,
    );
  }
  if (kind === 'campaign' && giving > 0)
    return patchField(
      base,
      'campaignGoal',
      [0.5, 1, 1.5].map((m, i) => niceUsd(giving * m, [5_000, 10_000, 25_000][i])),
    );
  if (kind === 'program' && ((ctx.rsvpCount ?? 0) > 0 || (ctx.volunteerCount ?? 0) > 0)) {
    const r = Math.max(15, (ctx.rsvpCount ?? 0) + (ctx.volunteerCount ?? 0));
    return patchField(
      base,
      'capacity',
      [Math.max(15, Math.round(r * 0.75)), Math.max(30, r), Math.max(50, Math.round(r * 1.5))].map(
        (n) => `${n} Participants`,
      ),
    );
  }
  return base;
}

export function parseDollarAmount(raw: string | undefined, fallback: number): number {
  const parsed = raw ? Number(raw.replace(/[^0-9]/g, '')) : NaN;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function defaultSetupValues(
  kind: SidePortalSetupKind,
  ctx?: SidePortalWorkspaceSetupContext,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const fl of resolveWorkspaceSetupSpec(kind, ctx).fields)
    out[fl.key] = fl.choices[fl.defaultIndex] ?? fl.choices[0] ?? '';
  return out;
}

const pv = (
  eyebrow: string,
  headline: string,
  summaryLines: string[],
  citations: string[],
  progressPercent?: number,
): SidePortalSetupPreview => ({
  eyebrow,
  headline,
  summaryLines,
  citations,
  ...(progressPercent !== undefined ? { progressPercent } : {}),
});

export function buildSidePortalSetupPreview(
  kind: SidePortalSetupKind,
  values: Record<string, string>,
  currentGoalBaseline = 0,
  ctx?: SidePortalWorkspaceSetupContext,
): SidePortalSetupPreview {
  const pfx = str(ctx?.orgName) ? `${str(ctx?.orgName)} · ` : '';
  if (kind === 'goal') {
    const t = parseDollarAmount(values.targetAmount, 100_000);
    const b = Math.max(0, currentGoalBaseline);
    const lines = [
      `Current verified baseline: $${b.toLocaleString()}`,
      `Remaining gap to target: $${Math.max(0, t - currentGoalBaseline).toLocaleString()}`,
    ];
    return pv(
      `${pfx}${values.goalCategory ?? 'Grants & Gifts ($)'} · ${values.horizon ?? '2027-03-31'}`,
      `Workspace Goal: ${values.targetAmount ?? '$100,000'}`,
      lines,
      ['Finances Operating Ledger', 'Active Workspace Goals'],
      Math.min(100, Math.round((b / t) * 100)),
    );
  }
  if (kind === 'donor_email') {
    const targets = selectSetupTargetDonors(
      values.segment,
      extractVerifiedWorkspaceDonors(ctx?.donations),
    );
    const s = targets.length === 1 ? targets[0] : undefined;
    const line1 = s
      ? `Directed recipient: ${s.name} (${s.email}) · ${fmtUsd(s.totalGiven)} across ${s.giftCount} gift(s)`
      : targets.length > 1
        ? `Directed recipients: ${targets.length} verified donors with recorded giving`
        : `Delivery mode: ${values.schedule ?? 'Morning Queue (9:00 AM)'}`;
    return pv(
      `${pfx}Donor Outreach · ${values.segment ?? 'Recent Unthanked Donors'}`,
      s ? `Personal Stewardship Note to ${s.name}` : 'Stewardship Impact Update (Approval Gated)',
      [line1, `Delivery schedule: ${values.schedule ?? 'Morning Queue (9:00 AM)'}`],
      ['Donors Gift Ledger', 'Active Program Outcomes'],
    );
  }
  if (kind === 'grant')
    return pv(
      `${pfx}Grant LOI & Submission Stage`,
      `Year 1 Request: ${values.requestedAmount ?? '$50,000'}`,
      [
        `Authorized sign-off officer: ${values.signerRole ?? 'Executive Director'}`,
        'Grounded narrative ready for human review before portal submission.',
      ],
      ['Organization 501(c)(3) Record', 'Grants Pipeline'],
    );
  if (kind === 'program')
    return pv(
      `${pfx}Program Cohort · ${values.languages ?? 'English + Spanish'}`,
      `Cohort Capacity: ${values.capacity ?? '50 Participants'}`,
      ['Pre-configured intake fields, volunteer shifts, and outcome milestones.'],
      ['Programs Roster', 'Staffing Schedule'],
    );
  if (kind === 'campaign')
    return pv(
      `${pfx}Public Campaign Preview · mindlight.studio`,
      `Thermometer Goal: ${values.campaignGoal ?? '$25,000'}`,
      [
        `Giving tier buttons: ${values.tiers ?? '$25 / $50 / $100'}`,
        'Stays unpublished until a named approver confirms launch.',
      ],
      ['Campaigns Record', 'Donors Restricted Match'],
    );
  return pv(
    `${pfx}Sample Event Preview · ${values.reminders ?? 'Email + SMS (EN/ES)'}`,
    `Public RSVP Page (${values.rsvpCap ?? '75 Attendees'})`,
    [
      'Outward-facing registration form and schedule ready for inspection.',
      'Not visible to community members until approved below.',
    ],
    ['Events Calendar', 'Volunteer Shift Roster'],
  );
}
