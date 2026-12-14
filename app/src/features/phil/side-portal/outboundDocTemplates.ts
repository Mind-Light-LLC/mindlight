/**
 * Editable outbound document, email, and report catalog for the Workspace Side
 * Portal. Organized into 4 standardized categories: Outreach, Finance,
 * Campaigns, and Operations. No em dashes.
 */
import type { SidePortalLiveDraftPayload } from './sidePortalTypes';
import { resolveOutboundDocBlueprint } from './outboundDocBlueprints';

export type OutboundDocCategory = 'all' | 'outreach' | 'finance' | 'campaigns' | 'operations';

export type OutboundDocKind =
  | 'donor_email'
  | 'mass_email'
  | 'giving_details'
  | 'report'
  | 'budget_vs_actual'
  | 'tax_990'
  | 'campaign_roi'
  | 'campaign_pledges'
  | 'donor_retention'
  | 'program_sheet'
  | 'sign_in_sheet'
  | 'meeting_minutes'
  | 'summary_doc';

export interface OutboundDocOption {
  kind: OutboundDocKind;
  category: Exclude<OutboundDocCategory, 'all'>;
  title: string;
  subtitle: string;
  formats: string;
  accentHex: string;
}

export const OUTBOUND_DOC_CATEGORIES: ReadonlyArray<{
  key: OutboundDocCategory;
  label: string;
}> = [
  { key: 'all', label: 'All' },
  { key: 'outreach', label: 'Outreach' },
  { key: 'finance', label: 'Finance' },
  { key: 'campaigns', label: 'Campaigns' },
  { key: 'operations', label: 'Operations' },
];

export const OUTBOUND_DOC_OPTIONS: readonly OutboundDocOption[] = [
  {
    kind: 'donor_email',
    category: 'outreach',
    title: 'Donor Email',
    subtitle: 'Personal thank-you, check-in, or donor thread',
    formats: 'Email · Send',
    accentHex: '#db2777',
  },
  {
    kind: 'mass_email',
    category: 'outreach',
    title: 'Mass Email & Newsletter',
    subtitle: 'Segment mailer, org update, or donor newsletter',
    formats: 'Mailer · Send',
    accentHex: '#db2777',
  },
  {
    kind: 'giving_details',
    category: 'outreach',
    title: 'Year-End Giving Statements',
    subtitle: 'IRS 501(c)(3) receipts, gift tiers, cover letter',
    formats: 'PDF · DOCX',
    accentHex: '#2563eb',
  },
  {
    kind: 'report',
    category: 'finance',
    title: 'Board Financial Package',
    subtitle: 'Cash, runway, budget vs actual, restricted funds',
    formats: 'PDF · DOCX · XLSX',
    accentHex: '#15803d',
  },
  {
    kind: 'budget_vs_actual',
    category: 'finance',
    title: 'Budget vs. Actual',
    subtitle: 'Org & program variance with cited ledger rows',
    formats: 'PDF · XLSX',
    accentHex: '#15803d',
  },
  {
    kind: 'tax_990',
    category: 'finance',
    title: 'Tax & 990 Workpapers',
    subtitle: 'CA RRF-1, grant spend-down, CPA export',
    formats: 'PDF · XLSX',
    accentHex: '#15803d',
  },
  {
    kind: 'campaign_roi',
    category: 'campaigns',
    title: 'Campaign ROI & Gift Pyramid',
    subtitle: 'Goal pacing, gift tiers, channel attribution',
    formats: 'PDF · XLSX · CSV',
    accentHex: '#7c3aed',
  },
  {
    kind: 'campaign_pledges',
    category: 'campaigns',
    title: 'Quiet-Phase & Pledge Pipeline',
    subtitle: 'Committed vs collected pledges & follow-ups',
    formats: 'PDF · XLSX',
    accentHex: '#7c3aed',
  },
  {
    kind: 'donor_retention',
    category: 'campaigns',
    title: 'Retention & Lapsed Brief',
    subtitle: 'YoY retention, LYBUNT households, outreach plan',
    formats: 'PDF · CSV',
    accentHex: '#db2777',
  },
  {
    kind: 'program_sheet',
    category: 'operations',
    title: 'Program Sheet',
    subtitle: 'One-page program goals, households, budget & impact',
    formats: 'PDF · DOCX',
    accentHex: '#0d9488',
  },
  {
    kind: 'sign_in_sheet',
    category: 'operations',
    title: 'Sign-In Sheet',
    subtitle: 'Events, pantry days, and volunteer shift check-in',
    formats: 'PDF · CSV',
    accentHex: '#0d9488',
  },
  {
    kind: 'meeting_minutes',
    category: 'operations',
    title: 'Meeting minutes',
    subtitle: 'Decisions, attendance, cited updates, next steps',
    formats: 'PDF · DOCX',
    accentHex: '#7c3aed',
  },
  {
    kind: 'summary_doc',
    category: 'operations',
    title: 'Summary doc',
    subtitle: 'One-page org, program, or grant brief',
    formats: 'PDF · DOCX',
    accentHex: '#d97706',
  },
];

export function filterOutboundDocs(
  category: OutboundDocCategory,
  query = '',
): readonly OutboundDocOption[] {
  const q = query.trim().toLowerCase();
  return OUTBOUND_DOC_OPTIONS.filter((doc) => {
    if (category !== 'all' && doc.category !== category) return false;
    if (!q) return true;
    return (
      doc.title.toLowerCase().includes(q) ||
      doc.subtitle.toLowerCase().includes(q) ||
      doc.category.toLowerCase().includes(q) ||
      doc.formats.toLowerCase().includes(q)
    );
  });
}

export function buildOutboundDocDraft(
  kind: OutboundDocKind,
  orgName?: string | null,
): SidePortalLiveDraftPayload {
  const safeOrg = orgName?.trim() || 'Our Organization';
  const bp = resolveOutboundDocBlueprint(kind, safeOrg);
  return {
    id: `outbound-${kind}-${Date.now()}`,
    kind: bp.draftKind,
    title: bp.title,
    subject: bp.subject,
    initialBody: bp.body,
    fallbackBody: bp.body,
    prompt: bp.prompt,
    citations: [],
    autoStream: false,
    domainLabel: bp.domainLabel,
    accentHex: bp.accentHex,
    eyebrowLabel: bp.eyebrowLabel,
    bodyLabel: bp.bodyLabel,
    artifactKind: bp.artifactKind,
  };
}
