/**
 * Pure jurisdiction chain, team coordinator/signer resolution, and directed
 * State Registration Renewal Note builder for WhereYouOperateWorkbench. No em dashes.
 */
import { useWorkspaceData, type WorkspaceData } from '@contexts/WorkspaceDataContext';
import { formatJurisdictionChain, hasJurisdictionOverlay } from '../cards/jurisdictionFormat';
import type { currentFacts } from '../data/compliancePageData';
import type { ComplianceSidePortalDraftInput } from './complianceSidePortalBridge';

type RegistrationStatus = 'Current' | 'Renewal due' | 'Pending' | 'Exempt';
export type DraftState = { status: RegistrationStatus; renewalDate: string };
export type RegSpec = readonly [string, string, string, string];
type RenewalParty = readonly [
  recName: string,
  recRole: string,
  to: string,
  signerName: string,
  signerRole: string,
  userId: string | undefined,
];

export const STATUS_OPTIONS: readonly RegistrationStatus[] = [
  'Current',
  'Renewal due',
  'Pending',
  'Exempt',
];

export const REGISTRATIONS: readonly RegSpec[] = [
  [
    'ca-rrf1',
    'CA AG Registry (Form RRF-1)',
    'Cal. Gov. Code 12586 & AB 488',
    'governance.ca_rrf1_standing',
  ],
  [
    'state-solicitation',
    'State Charitable Solicitation Renewal',
    'State Charitable Solicitation Filing',
    'governance.state_solicitation_standing',
  ],
];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NAME_KEYS = ['full_name', 'display_name', 'name'] as const;
const ROLE_KEYS = ['title', 'role'] as const;

export function useOptionalWorkspaceData(): WorkspaceData | null {
  const readContext = useWorkspaceData;
  try {
    return readContext();
  } catch {
    return null;
  }
}

export const asRec = (v: unknown): Record<string, unknown> | null =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

const pick = (v: unknown, keys: readonly string[]): string => {
  const r = asRec(v);
  for (const k of keys) if (typeof r?.[k] === 'string' && r[k].trim()) return r[k].trim();
  return '';
};

const fmtRole = (raw: string, fb: string) =>
  /^(finance|treasurer)$/i.test(raw)
    ? 'Finance & Compliance Lead'
    : raw
      ? raw.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
      : fb;

export { hasJurisdictionOverlay };

export function formatChain(np: Record<string, unknown> | null): string {
  return formatJurisdictionChain(np);
}

export function deriveEntries(
  hasOverlay: boolean,
  held: ReturnType<typeof currentFacts>,
  overrides: Record<string, Partial<DraftState>>,
): Record<string, DraftState> {
  const fb: RegistrationStatus = hasOverlay ? 'Current' : 'Pending';
  const out: Record<string, DraftState> = {};
  for (const [key, , , fieldKey] of REGISTRATIONS) {
    const row = held.get(fieldKey);
    const st = asRec(row?.value_structured);
    const sc = typeof row?.value_scalar === 'string' ? row.value_scalar : '';
    const status = STATUS_OPTIONS.find((o) => o === st?.status || sc.startsWith(o)) ?? fb;
    const dt = pick(st, ['renewalDate']) || /\((\d{4}-\d{2}-\d{2})\)/.exec(sc)?.[1] || '';
    out[key] = {
      status: overrides[key]?.status ?? status,
      renewalDate: overrides[key]?.renewalDate ?? dt,
    };
  }
  return out;
}

export function resolveParty(
  orgName: string,
  np: Record<string, unknown> | null,
  identityEmail: string | null,
  ws: WorkspaceData | null,
  auth: { user?: unknown; profile?: unknown },
): RenewalParty {
  const au = auth.user ?? ws?.user;
  const ap = auth.profile ?? ws?.profile;
  const userId = pick(au, ['id']) || undefined;
  const team = Array.isArray(ws?.team) ? ws.team : [];
  const nm = (m: unknown) => pick(m, NAME_KEYS) || pick(asRec(m)?.profiles, NAME_KEYS);
  const ml = (m: unknown) =>
    [pick(m, ['email', 'invited_email'])].find((e) => EMAIL_RE.test(e)) ?? '';
  const self = team.find(
    (m) => (userId && asRec(m)?.profile_id === userId) || ml(m) === identityEmail,
  );
  const exec = team.find((m) =>
    /^(executive_director|founder|owner|admin)$/i.test(pick(m, ['role'])),
  );
  const coord =
    team.find(
      (m) =>
        Boolean(ml(m)) && /^(finance|treasurer|compliance|operations)$/i.test(pick(m, ['role'])),
    ) ?? team.find((m) => Boolean(ml(m)));
  const signerName =
    nm(ap) || nm(asRec(au)?.user_metadata) || nm(self) || nm(exec) || pick(np, ['contact_name']);
  const signerRole = fmtRole(
    pick(self, ROLE_KEYS) || pick(ap, ROLE_KEYS) || pick(exec, ROLE_KEYS),
    'Executive Leadership',
  );
  const to =
    [
      ml(coord),
      pick(np, ['contact_email', 'email']),
      identityEmail ?? '',
      pick(au, ['email']),
    ].find((e) => EMAIL_RE.test(e)) ?? '';
  const recName =
    nm(coord) || pick(np, ['contact_name']) || signerName || `${orgName} Compliance Lead`;
  return [
    recName,
    fmtRole(pick(coord, ROLE_KEYS), 'Compliance Lead'),
    to,
    signerName,
    signerRole,
    userId,
  ];
}

export function buildRenewalDraft(
  nonprofitId: string | null,
  orgName: string,
  np: Record<string, unknown> | null,
  chain: string,
  entries: Record<string, DraftState>,
  [recName, recRole, to, signerName, signerRole]: RenewalParty,
  autoStream = false,
): ComplianceSidePortalDraftInput {
  const ein = pick(np, ['ein']);
  const lines = REGISTRATIONS.map(
    ([k, l, a]) =>
      `- ${l} (${a}): ${entries[k]?.status ?? 'Pending'}${entries[k]?.renewalDate ? `, due ${entries[k].renewalDate}` : ''}`,
  );
  const tail = signerName
    ? `${signerName}\n${signerRole}, ${orgName}`
    : `${signerRole}, ${orgName}`;
  const body = `Dear ${recName},\n\nCharitable registration standing for ${orgName}${ein ? ` (EIN ${ein})` : ''} (${chain}):\n\n${lines.join('\n')}\n\nPlease confirm upcoming Form RRF-1 (Cal. Gov. Code 12586 and AB 488) and solicitation renewal dates.\n\nSincerely,\n${tail}`;
  const subject = `${orgName}: Charitable registration renewal standing (${chain})`;
  return {
    id: `state-registration-renewal-${nonprofitId ?? 'org'}`,
    kind: 'stewardship_note',
    artifactKind: 'compliance-packet',
    title: 'State Registration Renewal Note',
    donorName: recName,
    ...(to ? { donorEmail: to } : {}),
    audienceLabel: `${recName} (${recRole})`,
    subject,
    initialBody: body,
    fallbackBody: body,
    prompt: `State Registration Renewal Note to ${recName} (${orgName}, ${chain}): ${lines.join('; ')}.`,
    citations: [
      `Jurisdiction Chain: ${chain}`,
      ...REGISTRATIONS.map(([k, l]) => `${l}: ${entries[k]?.status ?? 'Pending'}`),
    ],
    autoStream,
  };
}
