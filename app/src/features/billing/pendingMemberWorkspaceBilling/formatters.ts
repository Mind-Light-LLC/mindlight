export function formatPlanType(plan: string | null | undefined): string {
  if (!plan || !String(plan).trim()) return 'Starter';
  return String(plan)
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function formatRole(role: string | null | undefined): string {
  if (!role) return '';
  return String(role).replace(/_/g, ' ');
}

export function formatRoleList(roles: string[]): string {
  const unique = [...new Set(roles.map((r) => String(r || '').trim()).filter(Boolean))];
  if (!unique.length) return '';
  return unique.map((r) => formatRole(r)).join(' · ');
}

const normRoleToken = (s: string) => s.toLowerCase().replace(/_/g, ' ').trim();

/** Single subtitle line: owners show "Owner · Executive Director" without duplicating job title. */
export function formatWorkspaceMemberSubtitle(member: {
  roles: string[];
  jobTitle: string | null;
  department: string | null;
}): string {
  const rolesNorm = member.roles.map((r) => normRoleToken(String(r)));
  const isOwner = rolesNorm.includes('owner');
  if (isOwner) {
    const hasEdRole = rolesNorm.includes('executive director');
    const jt = member.jobTitle?.trim() || '';
    if (hasEdRole || (jt && normRoleToken(jt) === 'executive director')) {
      return 'Owner · Executive Director';
    }
    if (jt) return `Owner · ${jt}`;
    return 'Owner';
  }
  return [formatRoleList(member.roles), member.jobTitle, member.department]
    .filter(Boolean)
    .join(' · ');
}

export function formatMax(n: number | undefined): string {
  if (n === undefined || n === null || !Number.isFinite(n) || n === Infinity) return 'Unlimited';
  return String(n);
}

export function formatBytes(bytes: number | null | undefined): string {
  const b = Number(bytes) || 0;
  if (b <= 0) return '0 MB';
  const gb = b / (1024 * 1024 * 1024);
  if (gb >= 1) return `${gb.toFixed(1)} GB`;
  const mb = b / (1024 * 1024);
  return `${mb.toFixed(0)} MB`;
}

/** Compact token/request count: 1500 -> "1.5K", 2_400_000 -> "2.4M". Mirrors the org billing card. */
export function formatTokenCount(value: number | null | undefined): string {
  const n = Number(value) || 0;
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(1)}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return `${n}`;
}

export function formatUsageDateHint(iso: string | null | undefined): string | null {
  if (!iso || !String(iso).trim()) return null;
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return null;
    return d.toLocaleDateString(undefined, { dateStyle: 'medium' });
  } catch {
    return null;
  }
}
