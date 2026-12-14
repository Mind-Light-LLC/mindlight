import type { LucideIcon } from 'lucide-react';
import {
  ShieldCheck,
  CreditCard,
  Lock,
  Globe,
  Scale,
  Users,
  Eye,
  Sparkles,
  Building2,
  ScrollText,
  Server,
  FileCheck,
  Gauge,
  Filter,
  ScanLine,
  Siren,
} from 'lucide-react';

/**
 * Supporting copy for /security. The seven ED statements live in
 * `securityClaims.ts`. Every string here must stay inside what those
 * claims (and their evidence files) already allow.
 */

export interface Standard {
  icon: LucideIcon;
  name: string;
  scope: string;
  note: string;
}

export const STANDARDS: Standard[] = [
  {
    icon: ShieldCheck,
    name: 'SOC 2 Type II (providers)',
    scope: 'Infrastructure',
    note: 'Supabase and Amazon Web Services publish SOC 2 Type II reports for their platforms. Mind Light the company does not hold SOC 2.',
  },
  {
    icon: CreditCard,
    name: 'PCI DSS Level 1',
    scope: 'Payments',
    note: 'Card data is processed entirely by Stripe. Mind Light stores zero card numbers.',
  },
  {
    icon: Lock,
    name: 'AES-256 at rest',
    scope: 'Data at rest',
    note: 'Supabase encrypts database volumes and backups at rest. We do not operate a separate encryption layer on top.',
  },
  {
    icon: Globe,
    name: 'TLS 1.2+',
    scope: 'In transit',
    note: 'Traffic to the product is encrypted in transit. Non-HTTPS requests are rejected or upgraded.',
  },
  {
    icon: Scale,
    name: 'Access, export, deletion',
    scope: 'Privacy',
    note: 'You can request access, correction, and deletion as described in our privacy policy. This is not a certification.',
  },
];

export const CLEARANCE_NOTE =
  'Mind Light the company does not hold SOC 2 certification and has not completed an independent penetration test. Those gaps are real. This page is the current posture, not a roadmap.';

export interface GovernanceRow {
  icon: LucideIcon;
  who: string;
  whoNote: string;
  sees: string;
  neverLabel: 'Never sees' | 'Your control';
  never: string;
}

export const GOVERNANCE_ROWS: GovernanceRow[] = [
  {
    icon: Users,
    who: 'Your team',
    whoNote: 'Staff and volunteers you invite',
    sees: 'What their role allows. Roles are granted by your executive director and enforced in the database.',
    neverLabel: 'Never sees',
    never:
      'Anything outside their role, unless a SECURITY DEFINER function is in play. Those functions bypass row-level security by design and are audited separately.',
  },
  {
    icon: Eye,
    who: 'Donors and the public',
    whoNote: 'Anyone outside your organization',
    sees: 'Your public profile and only what you choose to publish.',
    neverLabel: 'Never sees',
    never:
      'Your donor lists, internal finances, notes, or drafts. Publishing is always your explicit choice.',
  },
  {
    icon: CreditCard,
    who: 'Stripe and Plaid',
    whoNote: 'Payment and bank partners',
    sees: 'Card processing happens at Stripe, and bank sign-in happens at Plaid, each with the minimum scope required.',
    neverLabel: 'Your control',
    never: 'Mind Light never stores card numbers or bank credentials.',
  },
  {
    icon: Sparkles,
    who: 'Phil, your AI',
    whoNote: 'Works inside your workspace',
    // The second sentence was added 2026-09-03. This row is the page's answer to
    // "what happens to what I type", and until then it described inference only,
    // which let a reader conclude that was all. A sample of turns is also scored
    // afterwards. An admin can stop that in Settings, then Team.
    sees: 'Your prompt and the workspace records needed to answer you. That context is sent to a model provider at inference. A sample of questions and answers is also scored afterwards for quality, which an admin can turn off.',
    neverLabel: 'Never sees',
    never: "Other organizations' records, your full database, card numbers, or bank credentials.",
  },
  {
    icon: Building2,
    who: 'Mind Light',
    whoNote: 'The company behind the platform',
    sees: 'Your workspace, stored encrypted and isolated per organization by row-level security.',
    neverLabel: 'Your control',
    never:
      'You own your record. Export organization records from Settings. Request account deletion from Settings, then Account; our team verifies the result against a 30 day target.',
  },
];

export const GOVERNANCE_FLOW_NOTE =
  'Your data leaves your workspace for work you set in motion: publishing a profile, processing a donation, sending a receipt, or asking Phil a question. Asking Phil sends context to a model provider.';

export interface CoverageFact {
  label: string;
  value: number;
  kind: 'dial' | 'stat';
  display: string;
  note: string;
}

export const COVERAGE: CoverageFact[] = [
  {
    label: 'Card numbers Mind Light stores',
    value: 0,
    kind: 'stat',
    display: 'Zero',
    note: 'Payments run through Stripe, a PCI DSS Level 1 provider.',
  },
  {
    label: 'Mind Light SOC 2',
    value: 0,
    kind: 'stat',
    display: 'None',
    note: 'The company does not hold SOC 2. Provider reports are theirs, not ours.',
  },
  {
    label: 'Independent penetration test',
    value: 0,
    kind: 'stat',
    display: 'None',
    note: 'We have not completed an independent pen test. We do not imply one is underway.',
  },
  {
    label: 'Self-serve deletion request',
    value: 1,
    kind: 'stat',
    display: 'Available',
    note: 'Settings, then Account. Submitting a request starts erasure; it does not mean deletion has finished. Our team verifies each request.',
  },
];

export interface Practice {
  icon: LucideIcon;
  title: string;
  detail: string;
  how: string[];
}

export const PRACTICES: Practice[] = [
  {
    icon: ShieldCheck,
    title: 'Row-level security',
    detail: 'Workspace rows are isolated per organization in PostgreSQL.',
    how: [
      'Policies are enforced by PostgreSQL, not only by application code.',
      'A signed-in user sees rows their membership allows.',
      'SECURITY DEFINER functions bypass row-level security by design and are covered by a separate audit.',
    ],
  },
  {
    icon: Server,
    title: 'Service-role isolation',
    detail: 'High-privilege keys run server-side only and do not ship to the browser.',
    how: [
      'High-privilege keys exist only inside server-side Edge Functions.',
      'The browser holds a public key whose reach is bounded by row-level security.',
    ],
  },
  {
    icon: FileCheck,
    title: 'Signed webhooks',
    detail: 'Stripe and Plaid callbacks are signature-verified before anything runs.',
    how: [
      'Every financial callback carries a cryptographic signature from the provider.',
      'The signature is verified before any processing; callbacks that fail are rejected.',
    ],
  },
  {
    icon: Gauge,
    title: 'Rate limiting',
    detail: 'Auth, payment, and AI endpoints are throttled to blunt abuse.',
    how: [
      'Sensitive endpoints carry per-minute limits.',
      'Limits blunt brute-force sign-in attempts and abusive automation.',
    ],
  },
  {
    icon: ScrollText,
    title: 'Audit logging',
    detail: 'Actor, action, and resource are recorded for governed changes.',
    how: [
      'Entries record whether the actor was a user, an agent, or the system.',
      'AI-driven writes that wait for approval stamp the signed-in user as the approver.',
    ],
  },
  {
    icon: Filter,
    title: 'Input and CORS hardening',
    detail: 'Edge Functions whitelist known origins.',
    how: [
      'Incoming data is checked before it is used.',
      'Edge Functions accept requests from known origins; others are refused.',
    ],
  },
  {
    icon: ScanLine,
    title: 'Dependency and secret scanning',
    detail: 'Automated dependency alerts and secret push-protection guard the codebase.',
    how: [
      'Automated alerts flag vulnerable dependencies as advisories are disclosed.',
      'Push protection blocks commits that contain keys or credentials before they land.',
    ],
  },
  {
    icon: Siren,
    title: 'Review gates and breach notice',
    detail: 'Automated gates run before code lands, and the law sets our breach notice duty.',
    how: [
      'Lint, structure, type, and secret-scanning gates run against every commit before it can land.',
      'If a breach affects your personal data, we notify you as the law requires. We do not run an automated shutdown path, and we do not publish a fixed notice window shorter than that.',
    ],
  },
];

export function collectSecurityDataCopy(): string {
  const parts: string[] = [
    ...STANDARDS.flatMap((s) => [s.name, s.scope, s.note]),
    CLEARANCE_NOTE,
    ...GOVERNANCE_ROWS.flatMap((row) => [row.who, row.whoNote, row.sees, row.never]),
    GOVERNANCE_FLOW_NOTE,
    ...COVERAGE.flatMap((fact) => [fact.label, fact.display, fact.note]),
    ...PRACTICES.flatMap((p) => [p.title, p.detail, ...p.how]),
  ];
  return parts.join('\n');
}
