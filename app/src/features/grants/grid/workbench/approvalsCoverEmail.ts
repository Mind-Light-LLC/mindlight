/**
 * Pure funder relationship resolver, leadership signer resolver, and 1:1
 * grant submission cover email composer for ApprovalsWorkbench. No em dashes.
 */
import type { ReviewerRole } from '@api';
import { useWorkspaceData, type WorkspaceData } from '@contexts/WorkspaceDataContext';
import {
  applicationFunder,
  applicationTitle,
  type EnrichedApplicationRow,
} from '../../workspace-v2/portfolio/applicationDisplay';
import type { RosterRow } from '../../workspace-v2/hooks/usePortfolioData';
import { buildGrantCitations, type GrantSidePortalDraftInput } from './grantSidePortalBridge';

export const ROLE_OPTIONS: ReadonlyArray<readonly [ReviewerRole, string, string]> = [
  ['executive', 'Executive', 'Executive Director'],
  ['grants_lead', 'Grants lead', 'Grants Lead'],
  ['program', 'Program', 'Program Director'],
  ['finance', 'Finance', 'Finance Director'],
];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function useOptionalWorkspaceData(): WorkspaceData | null {
  const readContext = useWorkspaceData;
  try {
    return readContext();
  } catch {
    return null;
  }
}

const asRec = (v: unknown) =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
const pick = (v: unknown, ...keys: string[]): string => {
  const r = asRec(v);
  for (const k of keys) if (typeof r?.[k] === 'string' && r[k].trim()) return r[k].trim();
  return '';
};
const fmtUsd = (n: number | null | undefined): string =>
  typeof n === 'number' && Number.isFinite(n) && n > 0
    ? `$${Math.round(n).toLocaleString('en-US')}`
    : '';

interface FunderRelationship {
  contactName: string;
  contactEmail: string;
  programName: string;
  deadline: string;
  reqUsd: string;
  awdUsd: string;
}

export function resolveFunderRel(row: EnrichedApplicationRow): FunderRelationship {
  const opp = asRec(row.grant_opportunity);
  const srcs = [row, opp, opp?.grantor_contact, row.creation_context];
  const find = (...keys: string[]) => srcs.map((s) => pick(s, ...keys)).find(Boolean) ?? '';
  const contactEmail =
    srcs
      .map((s) => pick(s, 'contact_email', 'funder_email', 'funder_contact_email', 'email'))
      .find((c) => EMAIL_RE.test(c)) ?? '';
  return {
    contactName: find('contact_name', 'program_officer', 'funder_contact_name', 'name'),
    contactEmail,
    programName: find('program_name', 'program_title'),
    deadline: pick(opp, 'deadline') || pick(row, 'reminder_date'),
    reqUsd: fmtUsd(row.amount_requested),
    awdUsd: fmtUsd(row.amount_awarded),
  };
}

interface ApprovalsSigner {
  name: string;
  roleTitle: string;
  orgName: string;
}

export function resolveApprovalsSigner(
  reviewerRole: ReviewerRole,
  roster: readonly RosterRow[],
  ws: WorkspaceData | null,
  auth: { user?: unknown; profile?: unknown },
): ApprovalsSigner {
  const au = auth.user ?? ws?.user;
  const ap = auth.profile ?? ws?.profile;
  const uid = pick(au, 'id');
  const pool = [...roster, ...(Array.isArray(ws?.team) ? ws.team : [])];
  const nm = (m: unknown) =>
    pick(m, 'full_name', 'display_name', 'name') ||
    pick(asRec(m)?.profiles, 'full_name', 'display_name', 'name');
  const self = uid ? pool.find((m) => asRec(m)?.profile_id === uid) : undefined;
  const lead = pool.find((m) =>
    /^(executive_director|founder|owner|admin)$/i.test(pick(m, 'role')),
  );
  const name =
    nm(ap) ||
    nm(asRec(au)?.user_metadata) ||
    nm(self) ||
    nm(lead) ||
    pick(ws?.nonprofit, 'executive_director', 'contact_name');
  const roleTitle = ROLE_OPTIONS.find(([k]) => k === reviewerRole)?.[2] ?? 'Executive Director';
  return { name, roleTitle, orgName: pick(ws?.nonprofit, 'name') };
}

export function composeCoverEmail(
  row: EnrichedApplicationRow,
  note: string,
  signer: ApprovalsSigner,
) {
  const title = applicationTitle(row);
  const funder = applicationFunder(row);
  const hasFunder = funder !== 'Funder not specified';
  const rel = resolveFunderRel(row);
  const who = rel.contactName || (hasFunder ? funder : undefined);
  const greeting =
    rel.contactName || (hasFunder ? `${funder} Grants Team` : 'Grants Review Committee');
  const req = rel.reqUsd ? ` requesting ${rel.reqUsd}` : '';
  const prior = rel.awdUsd
    ? ` We remain grateful for ${hasFunder ? funder : 'your'} prior ${rel.awdUsd} award commitment on our record.`
    : '';
  const signOff = signer.name ? `${signer.name}, ${signer.roleTitle}` : signer.roleTitle;
  const footer = signer.orgName ? `${signer.roleTitle}, ${signer.orgName}` : signer.roleTitle;
  const body = `Dear ${greeting},\n\nOn behalf of ${signer.orgName || 'our organization'}, please find our completed grant submission for ${title}${req}${rel.programName ? ` in support of ${rel.programName}` : ''}${rel.deadline ? ` ahead of the ${rel.deadline} deadline` : ''}.${prior}\n\nThis application has been reviewed and approved through human governance by ${signOff}, and every figure and commitment reflects our verified organizational record.${note ? `\n\nReviewer sign-off note: ${note}` : ''}\n\nSincerely,\n${signer.name ? `${signer.name}\n${footer}` : footer}`;
  const subject = signer.orgName
    ? `Grant Application Submission: ${title} (${signer.orgName})`
    : `Grant Application Submission: ${title}`;
  const extra = [
    rel.contactName && `Funder contact: ${rel.contactName}`,
    rel.programName && `Program commitment: ${rel.programName}`,
    `Human sign-off role: ${signOff}`,
    note && `Reviewer sign-off note: ${note}`,
  ].flatMap((x) => (x ? [x] : []));
  const prompt = `Draft a 1:1 grant submission cover email to ${greeting} at ${funder} for "${title}"${req} from ${signOff}${signer.orgName ? ` at ${signer.orgName}` : ''}. Cite only verified Grants facts with zero fill-in placeholders.`;
  const draft: GrantSidePortalDraftInput = {
    id: `grant-cover-email-${row.id}`,
    kind: 'stewardship_note',
    artifactKind: 'grant-section',
    eyebrowLabel: 'Submission Release Cover Note',
    bodyLabel: 'Submission Cover Email',
    ...(who ? { donorName: who } : {}),
    ...(rel.contactEmail ? { donorEmail: rel.contactEmail } : {}),
    audienceLabel: who ?? 'Funder Review',
    title: `${title} · Submission Cover Email`,
    subject,
    initialBody: body,
    fallbackBody: body,
    prompt,
    citations: buildGrantCitations(row, extra),
    autoStream: true,
  };
  return { draft, rel, title, funder, hasFunder };
}
