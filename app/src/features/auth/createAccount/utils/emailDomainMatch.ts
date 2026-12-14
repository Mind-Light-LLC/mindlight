/**
 * Lightweight, client-side "does this work email belong to this organization"
 * check used by the create-account form. This is a UX affordance only — the
 * authoritative verification lives in the `verify-ein-affiliation` edge
 * function and the server-side claim decision.
 */

const EMAIL_REGEX = /^[^\s@]+@([^\s@]+)$/;
const GENERIC_EMAIL_DOMAINS = new Set([
  'gmail.com',
  'googlemail.com',
  'yahoo.com',
  'ymail.com',
  'outlook.com',
  'hotmail.com',
  'live.com',
  'aol.com',
  'icloud.com',
  'me.com',
  'mac.com',
  'proton.me',
  'protonmail.com',
  'pm.me',
  'msn.com',
]);

export function extractEmailDomain(email: string): string | null {
  const match = EMAIL_REGEX.exec(email.trim().toLowerCase());
  if (!match) return null;
  const domain = match[1].trim();
  if (!domain.includes('.')) return null;
  return domain;
}

export function extractHostFromUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let candidate = raw.trim().toLowerCase();
  if (!candidate) return null;
  if (!/^https?:\/\//.test(candidate)) {
    candidate = `https://${candidate}`;
  }
  try {
    const host = new URL(candidate).hostname;
    if (!host) return null;
    return host.replace(/^www\./, '');
  } catch {
    return null;
  }
}

function registrableRoot(host: string): string {
  const parts = host.split('.').filter(Boolean);
  if (parts.length <= 2) return host;
  return parts.slice(-2).join('.');
}

export function domainsAreRelated(emailDomain: string, websiteHost: string): boolean {
  if (!emailDomain || !websiteHost) return false;
  if (emailDomain === websiteHost) return true;
  const emailRoot = registrableRoot(emailDomain);
  const siteRoot = registrableRoot(websiteHost);
  if (emailRoot === siteRoot) return true;
  if (emailDomain.endsWith(`.${siteRoot}`)) return true;
  if (websiteHost.endsWith(`.${emailRoot}`)) return true;
  return false;
}

export function isGenericEmailDomain(emailDomain: string): boolean {
  return GENERIC_EMAIL_DOMAINS.has(emailDomain);
}

export interface EmailOrgMatchInput {
  email: string;
  websiteUrl?: string | null;
  contactEmail?: string | null;
}

export type EmailOrgMatchResult =
  | { kind: 'match'; domain: string; via: 'website' | 'contact_email' }
  | { kind: 'generic'; domain: string }
  | { kind: 'mismatch'; domain: string; siteHost: string }
  | { kind: 'incomplete' };

/**
 * Decide whether a work email appears to belong to the given organization
 * based on the nonprofit's website (and/or contact email). Returns
 * "incomplete" when we don't have enough signal to show UI feedback yet.
 */
export function evaluateEmailOrgMatch(input: EmailOrgMatchInput): EmailOrgMatchResult {
  const domain = extractEmailDomain(input.email);
  if (!domain) return { kind: 'incomplete' };

  if (isGenericEmailDomain(domain)) {
    return { kind: 'generic', domain };
  }

  const contactDomain = input.contactEmail ? extractEmailDomain(input.contactEmail) : null;
  if (contactDomain && domainsAreRelated(domain, contactDomain)) {
    return { kind: 'match', domain, via: 'contact_email' };
  }

  const siteHost = extractHostFromUrl(input.websiteUrl || '');
  if (!siteHost) return { kind: 'incomplete' };

  if (domainsAreRelated(domain, siteHost)) {
    return { kind: 'match', domain, via: 'website' };
  }

  return { kind: 'mismatch', domain, siteHost };
}
