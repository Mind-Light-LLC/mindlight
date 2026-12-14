/**
 * Per-tenant sender identity on Amazon SES. Pure: no AWS SDK, no fetch, no Deno APIs.
 *
 * WHY SES AND NOT RESEND (decided 2026-09-07). Resend Scale carries 1,000 domains at $90
 * a month flat; SES carries 10,000 identities and 10,000 tenants at $0.16 per 1,000 emails
 * with no platform fee, and its Tenants feature gives each org its own reputation metrics,
 * its own suppression list, and automatic pausing of a tenant whose bounce or complaint
 * rate goes bad. That last part is the guardrail the July sender-identity research wrote
 * down as non-negotiable: one org's complaints must not sink everyone else's deliverability.
 *
 * WHAT SES MAKES HARDER, recorded so nobody rediscovers it:
 *   - A new SES account is SANDBOXED. 200 messages a day, and only to addresses that have
 *     been verified. Production access is a support request, answered in about a day, and
 *     it is routinely refused unless bounce and complaint handling already exists.
 *   - SES suspends an account automatically at roughly 10% bounce or 0.5% complaint, and
 *     puts it under review well before that. Resend absorbed this for us; now we own it.
 *   - There is no provider-side "send and forget". Bounces and complaints arrive on SNS and
 *     have to be written into `communication_suppression` (hashed, see the attestation).
 *
 * This module is the pure half: turning a domain into the DNS records an org must publish,
 * and turning what SES reports back into a status. Everything that talks to AWS lives in
 * the edge function, so the rules below are testable without credentials.
 *
 * No `any`.
 */

/** Lifecycle of one org's sending domain. Mirrors the column of the same name. */
export type SenderDomainStatus = 'pending' | 'verified' | 'failed';

/** What a record is for, so the UI can explain it rather than showing raw DNS. */
export type DnsRecordPurpose = 'dkim' | 'mail-from-mx' | 'mail-from-spf' | 'dmarc';

/** One row an org publishes at their DNS host. Stored as `dns_records` jsonb. */
export interface DnsRecord {
  type: 'CNAME' | 'TXT' | 'MX';
  /** Fully qualified record name. */
  name: string;
  value: string;
  purpose: DnsRecordPurpose;
  /** MX only. SES asks for 10. */
  priority?: number;
}

/**
 * Normalize a domain a human typed into the bare, lowercased form the table stores.
 *
 * Accepts what people actually paste (a URL, an address, trailing dots, whitespace, mixed
 * case) and returns null for anything that is not a plain registrable domain. The check
 * mirrors the `org_sso_domains_domain_format` constraint, so a value that passes here
 * cannot then be rejected by the database.
 */
export function normalizeDomain(input: string): string | null {
  if (typeof input !== 'string') return null;
  let value = input.trim().toLowerCase();
  if (value.length === 0) return null;

  // A pasted URL: keep the host.
  value = value.replace(/^[a-z][a-z0-9+.-]*:\/\//, '');
  // A pasted email address: keep the domain.
  const at = value.lastIndexOf('@');
  if (at !== -1) value = value.slice(at + 1);
  // Path, query, port, trailing dot.
  value = value.split('/')[0].split('?')[0].split(':')[0].replace(/\.+$/, '');

  if (value.length === 0 || value.length > 253) return null;
  if (/[@/:\s]/.test(value)) return null;
  if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(value)) return null;
  return value;
}

/** Local parts an org may send as. Anything else is refused rather than sanitized. */
const LOCAL_PART_RE = /^[a-z0-9]([a-z0-9._-]*[a-z0-9])?$/;

/**
 * Build the From address for a verified domain. Returns null when either half is invalid,
 * so a caller cannot assemble a header out of unvalidated pieces.
 */
export function senderAddress(localPart: string, domain: string): string | null {
  const local = (localPart ?? '').trim().toLowerCase();
  const host = normalizeDomain(domain ?? '');
  if (!host) return null;
  if (local.length === 0 || local.length > 64 || !LOCAL_PART_RE.test(local)) return null;
  return `${local}@${host}`;
}

/**
 * The three CNAMEs SES Easy DKIM asks for.
 *
 * SES returns three tokens from CreateEmailIdentity; each becomes
 * `<token>._domainkey.<domain>` pointing at `<token>.dkim.amazonses.com`. All three must
 * resolve before SES reports the identity as verified, which is why the surface shows them
 * as one set rather than three independent steps.
 */
export function dkimRecords(domain: string, tokens: readonly string[]): DnsRecord[] {
  const host = normalizeDomain(domain);
  if (!host || !Array.isArray(tokens)) return [];
  return tokens
    .filter((token) => typeof token === 'string' && token.trim().length > 0)
    .map((token) => ({
      type: 'CNAME' as const,
      name: `${token.trim()}._domainkey.${host}`,
      value: `${token.trim()}.dkim.amazonses.com`,
      purpose: 'dkim' as const,
    }));
}

/**
 * The custom MAIL FROM records.
 *
 * WHY THIS IS NOT OPTIONAL. Without a custom MAIL FROM the envelope sender stays on an
 * amazonses.com subdomain, so SPF authenticates Amazon's domain and not the org's. DKIM
 * alone still gives DMARC alignment, so the mail passes, but the org's own DMARC reports
 * show SPF failing on every message, which is the first thing a suspicious IT department
 * looks at. Publishing these two makes both halves align.
 */
export function mailFromRecords(domain: string, subdomain: string, region: string): DnsRecord[] {
  const host = normalizeDomain(domain);
  const label = (subdomain ?? '').trim().toLowerCase();
  const awsRegion = (region ?? '').trim().toLowerCase();
  if (!host || !LOCAL_PART_RE.test(label) || awsRegion.length === 0) return [];
  const mailFrom = `${label}.${host}`;
  return [
    {
      type: 'MX',
      name: mailFrom,
      value: `feedback-smtp.${awsRegion}.amazonses.com`,
      purpose: 'mail-from-mx',
      priority: 10,
    },
    {
      type: 'TXT',
      name: mailFrom,
      value: 'v=spf1 include:amazonses.com ~all',
      purpose: 'mail-from-spf',
    },
  ];
}

/**
 * A starting DMARC record, offered only when the org publishes none.
 *
 * `p=none` on purpose: it turns reporting on without changing how any mail is treated.
 * Suggesting `p=reject` to an organisation that also sends through a newsletter tool and a
 * booking system is how you break their unrelated mail on our advice.
 */
export function dmarcSuggestion(domain: string, reportTo: string): DnsRecord | null {
  const host = normalizeDomain(domain);
  if (!host) return null;
  const rua = (reportTo ?? '').trim().length > 0 ? `; rua=mailto:${reportTo.trim()}` : '';
  return {
    type: 'TXT',
    name: `_dmarc.${host}`,
    value: `v=DMARC1; p=none${rua}`,
    purpose: 'dmarc',
  };
}

/** What SES reports back about an identity, narrowed to what decides the status. */
export interface SesIdentityReport {
  /** DkimAttributes.Status: PENDING | SUCCESS | FAILED | TEMPORARY_FAILURE | NOT_STARTED */
  dkimStatus: string;
  /** VerifiedForSendingStatus. False until SES is satisfied. */
  verifiedForSending: boolean;
  /** MailFromAttributes.MailFromDomainStatus, when a custom MAIL FROM was set. */
  mailFromStatus?: string;
}

/**
 * Turn an SES report into the status we store.
 *
 * FAILED IS NOT PERMANENT, and the wording matters because it drives what the surface
 * offers. SES reports FAILED after 72 hours of not finding the records, which in practice
 * means the org has not published them yet, not that the domain is unusable. So `failed`
 * here means "retry after fixing DNS", and the surface must say that rather than
 * "rejected".
 *
 * A TEMPORARY_FAILURE stays `pending`: SES is still looking, and flipping the row to failed
 * would tell the org to act when there is nothing to do.
 */
export function statusFromSes(report: SesIdentityReport): SenderDomainStatus {
  const dkim = (report.dkimStatus ?? '').toUpperCase();
  if (dkim === 'SUCCESS' && report.verifiedForSending) return 'verified';
  if (dkim === 'FAILED') return 'failed';
  return 'pending';
}

/**
 * Everything still standing between this domain and a send, in the org's words. Empty means
 * the records are in place and SES is satisfied.
 */
export function verificationProblems(report: SesIdentityReport): string[] {
  const problems: string[] = [];
  const dkim = (report.dkimStatus ?? '').toUpperCase();

  if (dkim === 'FAILED') {
    problems.push(
      'Amazon could not find the DKIM records after 72 hours. Check they are published exactly as shown, then start verification again.',
    );
  } else if (dkim !== 'SUCCESS') {
    problems.push('The DKIM records are not visible yet. DNS changes can take up to 72 hours.');
  }

  const mailFrom = (report.mailFromStatus ?? '').toUpperCase();
  if (mailFrom.length > 0 && mailFrom !== 'SUCCESS') {
    problems.push(
      'The MX and SPF records for the sending subdomain are not in place yet, so your own DMARC reports will show SPF failing.',
    );
  }

  if (dkim === 'SUCCESS' && !report.verifiedForSending) {
    problems.push(
      'Amazon has the records but has not enabled sending yet. This usually clears on its own.',
    );
  }

  return problems;
}

/**
 * SES tenant name for an org.
 *
 * Tenant names are constrained (letters, digits, hyphens, underscores), and a nonprofit id
 * is free-form text in this database, so it is sanitized rather than trusted. The `org-`
 * prefix keeps our tenants distinguishable from anything created by hand in the console.
 */
export function tenantNameFor(nonprofitId: string): string | null {
  const id = (nonprofitId ?? '').trim().toLowerCase();
  if (id.length === 0) return null;
  const safe = id.replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '');
  return safe.length > 0 ? `org-${safe}`.slice(0, 64) : null;
}
