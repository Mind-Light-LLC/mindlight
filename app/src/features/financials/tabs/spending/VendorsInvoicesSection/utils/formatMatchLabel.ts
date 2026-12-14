/**
 * Format Inbox match rows for vendor history, e.g. "paid via Chase •••• 3/2".
 */

const LAST4_RE = /(?:\*{2,}|•{2,}|x{2,}|X{2,}|\.{2,}|#{2,}|&bull;{2,})?\s*(\d{4})\b/;

export function extractAccountMask(accountName: string | null | undefined): string {
  const raw = (accountName || '').trim();
  if (!raw) return 'bank';
  const last4 = raw.match(LAST4_RE)?.[1];
  // Prefer leading institution token (Chase Checking (...1234) -> Chase)
  const institution = raw.split(/[\s(·\-|/]/).find((p) => /[A-Za-z]/.test(p)) || raw;
  const cleanInst = institution.replace(/[^A-Za-z0-9&]/g, '') || 'bank';
  if (last4) return `${cleanInst} •••• ${last4}`;
  return cleanInst;
}

export function formatMatchPaidLabel(args: {
  accountName?: string | null;
  matchedAt?: string | null;
  transactionDate?: string | null;
}): string {
  const whenRaw = args.matchedAt || args.transactionDate;
  let when = '';
  if (whenRaw) {
    const d = new Date(whenRaw);
    if (!Number.isNaN(d.getTime())) {
      when = d.toLocaleDateString('en-US', { month: 'numeric', day: 'numeric' });
    }
  }
  const via = extractAccountMask(args.accountName);
  return when ? `paid via ${via} ${when}` : `paid via ${via}`;
}
