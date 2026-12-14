/**
 * Deterministic Tier-2 channel egress DLP and zero-PHI pointer enforcement
 * for consumer messaging transports (iMessage, SMS, email) without a carrier
 * or mailbox HIPAA BAA. Pure, zero I/O, zero `any`, zero em/en dashes.
 */

export const DEFAULT_CHANNEL_WORKSPACE_LINK = 'https://mindlight.studio/dashboard?tab=home';
export const REDACTED_TOKEN = '[REDACTED]';

export interface ChannelEgressDlpInput {
  readonly text: string;
  readonly hipaaOrConfidentialMode?: boolean;
  readonly workspaceLink?: string | null;
  readonly stagedActionCount?: number;
  readonly citationCount?: number;
}

export interface ChannelEgressDlpResult {
  text: string;
  redacted: boolean;
  pointerOnly: boolean;
  reasons: string[];
}

export interface EmailEgressDlpInput {
  readonly subject: string;
  readonly html?: string | null;
  readonly text?: string | null;
  readonly hipaaOrConfidentialMode?: boolean;
  readonly workspaceLink?: string | null;
  readonly stagedActionCount?: number;
  readonly citationCount?: number;
}

export interface EmailEgressDlpResult {
  readonly subject: string;
  readonly html: string;
  readonly text: string;
  readonly redacted: boolean;
  readonly pointerOnly: boolean;
  readonly reasons: string[];
}

/** Accept only canonical https://mindlight.studio links; default to Home inbox. */
export function resolveSafeWorkspaceLink(workspaceLink?: string | null): string {
  const raw = typeof workspaceLink === 'string' ? workspaceLink.trim() : '';
  return raw === 'https://mindlight.studio' || raw.startsWith('https://mindlight.studio/')
    ? raw
    : DEFAULT_CHANNEL_WORKSPACE_LINK;
}

/** Validate 13-19 digit payment card candidates with the ISO/IEC 7812 Luhn check. */
export function passesLuhn(digits: string): boolean {
  if (digits.length < 13 || digits.length > 19 || !/^\d+$/.test(digits) || /^0+$/.test(digits)) {
    return false;
  }
  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let d = digits.charCodeAt(i) - 48;
    if (shouldDouble) d = d * 2 > 9 ? d * 2 - 9 : d * 2;
    sum += d;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

const MINDLIGHT_URL_RE = /https?:\/\/(?:[A-Za-z0-9-]+\.)*mindlight\.studio(?:\/[^\s)"'<>]*)?/gi;
const EMAIL_SCAN_RE = /\b([A-Za-z0-9._%+-]+)@([A-Za-z0-9.-]+\.[A-Za-z]{2,})\b/g;
const PHONE_SCAN_RE =
  /(?<![A-Za-z0-9$+-])(?:\+\d{1,3}[\s.-]?(?:\(\d{2,4}\)|\d{2,4})[\s.-]?\d{3,4}[\s.-]?\d{4}|(?:\+?1[\s.-]?)?\(\d{3}\)\s*\d{3}[\s.-]?\d{4}|(?:\+?1[\s.-])?\d{3}[.-]\d{3}[.-]\d{4})(?![A-Za-z0-9-])/g;

function countDistinctExternalContacts(text: string): { emailCount: number; phoneCount: number } {
  const cleaned = text.replace(MINDLIGHT_URL_RE, ' ');
  const emails = new Set<string>();
  for (const m of cleaned.matchAll(EMAIL_SCAN_RE)) {
    const domain = m[2].toLowerCase();
    if (domain !== 'mindlight.studio' && !domain.endsWith('.mindlight.studio')) {
      emails.add(`${m[1].toLowerCase()}@${domain}`);
    }
  }
  const phones = new Set<string>();
  for (const m of cleaned.matchAll(PHONE_SCAN_RE)) {
    const digits = m[0].replace(/\D/g, '');
    if (digits.length >= 10 && digits.length <= 15) {
      phones.add(digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits);
    }
  }
  return { emailCount: emails.size, phoneCount: phones.size };
}

const CONFIDENTIAL_PATTERNS = [
  /\[CONFIDENTIAL\][\s\S]*?\[\/CONFIDENTIAL\]/gi,
  /\[(?:CONFIDENTIAL|RESTRICTED\s+CASE\s+NOTE|DV\s+CONFIDENTIAL|SHELTER\s+CONFIDENTIAL)\][^\n<]*/gi,
  /\bconfidential(?:_case)?_note\s*:[^\n<]*/gi,
  /(?:\b(?:dv|domestic\s+violence|shelter|safe\s*house)\s+survivor\b[^\n<.]*|\b(?:dv|domestic\s+violence|shelter|safe\s*house)\s+(?:client|resident|case|intake)\s*[:#=-]\s*[^\n<]+|\bsurvivor_(?:id|code|case|record)\s*[:#=-]?\s*[^\s,;)<]+)/gi,
];
const SECRET_TOKEN_RE =
  /\b(?:sk-[A-Za-z0-9_-]{16,}|sk_(?:live|test)_[A-Za-z0-9]{16,}|rk_(?:live|test)_[A-Za-z0-9]{16,}|whsec_[A-Za-z0-9_-]{16,}|gh[pousr]_[A-Za-z0-9]{20,}|xox[baprs]-[A-Za-z0-9-]{16,}|AKIA[0-9A-Z]{16})\b|\bBearer\s+[A-Za-z0-9._~+/=-]{20,}|\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g;
const LABELED_SECRET_RE =
  /\b(client_secret|oauth_secret|refresh_token|access_token|api_key|apikey)(\s*[:=]\s*)(['"]?)[A-Za-z0-9._~+/=-]{12,}\3/gi;
const LABELED_SSN_RE =
  /\b(ssn|itin|social\s+security(?:\s+number)?)\b(\s*[:#=-]?\s*)\d{3}[\s-]?\d{2}[\s-]?\d{4}\b/gi;
const HYPHENATED_SSN_RE = /(?<![A-Za-z0-9-])\d{3}-\d{2}-\d{4}(?![A-Za-z0-9-])/g;
const CARD_CANDIDATE_RE =
  /(?<![A-Za-z0-9+-])(?:\d{13,19}|\d{4}[ -]\d{4}[ -]\d{4}[ -]\d{1,7}|\d{4}[ -]\d{6}[ -]\d{5})(?![A-Za-z0-9-])/g;
const BANK_CONTEXT_RE =
  /\b(routing(?:\s*(?:number|num|no|#))?|account(?:\s*(?:number|num|no|#))?|acct(?:\s*(?:number|num|no|#))?|aba(?:\s*(?:routing)?(?:\s*(?:number|num|no|#))?)?|iban)(\s*(?:[:#=-]|is)?\s*)([A-Z]{2}\d{2}[A-Z0-9]{10,30}|\d[\d -]{7,19}\d)\b/gi;

/** Scrub inline secrets, SSNs, payment cards, bank numbers, and confidential notes. */
export function scrubInlineEgressTokens(text: string): {
  text: string;
  redacted: boolean;
  reasons: string[];
} {
  let working = text;
  const reasons = new Set<string>();
  const apply = (re: RegExp, reason: string, fn: (...args: string[]) => string): void => {
    working = working.replace(re, (...args: string[]) => {
      const next = fn(...args);
      if (next !== args[0]) reasons.add(reason);
      return next;
    });
  };
  for (const re of CONFIDENTIAL_PATTERNS) apply(re, 'confidential_case_note', () => REDACTED_TOKEN);
  apply(SECRET_TOKEN_RE, 'secret_or_token', () => REDACTED_TOKEN);
  apply(LABELED_SECRET_RE, 'secret_or_token', (_f, k, s) => `${k}${s}${REDACTED_TOKEN}`);
  apply(LABELED_SSN_RE, 'ssn_or_itin', (_f, label, sep) => `${label}${sep}${REDACTED_TOKEN}`);
  apply(HYPHENATED_SSN_RE, 'ssn_or_itin', () => REDACTED_TOKEN);
  apply(CARD_CANDIDATE_RE, 'payment_card_luhn', (cand) =>
    passesLuhn(cand.replace(/\D/g, '')) ? REDACTED_TOKEN : cand,
  );
  apply(BANK_CONTEXT_RE, 'bank_account_or_routing', (full, label, sep, rawNum) => {
    const t = rawNum.trim();
    if (/^\d{2}-\d{7}$/.test(t)) return full;
    const digits = t.replace(/\D/g, '');
    return /^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/i.test(t.replace(/[\s-]/g, '')) ||
      (digits.length >= 9 && digits.length <= 17)
      ? `${label}${sep}${REDACTED_TOKEN}`
      : full;
  });
  return { text: working, redacted: reasons.size > 0, reasons: [...reasons] };
}

/** Enforce zero-PHI pointer mode and deterministic Tier-2 DLP before channel egress. */
export function scrubTier2ChannelEgress(input: ChannelEgressDlpInput): ChannelEgressDlpResult {
  const link = resolveSafeWorkspaceLink(input.workspaceLink);
  if (input.hipaaOrConfidentialMode === true) {
    const stagedCount = Math.max(0, Math.floor(input.stagedActionCount ?? 0));
    const citeCount = Math.max(0, Math.floor(input.citationCount ?? 0));
    const text =
      stagedCount > 0
        ? `Phil prepared ${stagedCount} item(s) for review. Protected workspace details are kept off text messages. Open securely: ${link}`
        : citeCount > 0
          ? `Phil has an update ready in your encrypted workspace (${citeCount} cited record(s); protected records are never sent over text). Open securely: ${link}`
          : `Phil has an update ready in your encrypted workspace (protected records are never sent over text). Open securely: ${link}`;
    return { text, redacted: true, pointerOnly: true, reasons: ['hipaa_or_confidential_mode'] };
  }
  const { emailCount, phoneCount } = countDistinctExternalContacts(input.text);
  if (emailCount > 3 || phoneCount > 3) {
    const reasons = [
      ...(emailCount > 3 ? ['bulk_email_list'] : []),
      ...(phoneCount > 3 ? ['bulk_phone_list'] : []),
    ];
    return {
      text: `Bulk contact details stay in your encrypted workspace: ${link}`,
      redacted: true,
      pointerOnly: true,
      reasons,
    };
  }
  const inline = scrubInlineEgressTokens(input.text);
  if (!inline.redacted)
    return { text: input.text, redacted: false, pointerOnly: false, reasons: [] };
  const notice = `Sensitive details stay in your encrypted workspace: ${link}`;
  const withNotice = /mindlight\.studio/i.test(inline.text)
    ? inline.text
    : inline.text.trim().length > 0
      ? `${inline.text.trim()} ${notice}`
      : notice;
  return { text: withNotice, redacted: true, pointerOnly: false, reasons: inline.reasons };
}

const escHtml = (v: string): string =>
  v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Scrub email subject, HTML, and plain text with Tier-2 DLP and zero-PHI pointer mode. */
export function scrubTier2EmailEgress(
  input: EmailEgressDlpInput,
  plainFromHtml: (html: string) => string,
): EmailEgressDlpResult {
  const link = resolveSafeWorkspaceLink(input.workspaceLink);
  const rawHtml = typeof input.html === 'string' ? input.html : '';
  const rawText =
    typeof input.text === 'string' && input.text.trim().length > 0
      ? input.text
      : rawHtml.length > 0
        ? plainFromHtml(rawHtml)
        : '';
  const safeLink = escHtml(link);
  if (input.hipaaOrConfidentialMode === true) {
    const stagedCount = Math.max(0, Math.floor(input.stagedActionCount ?? 0));
    const p = scrubTier2ChannelEgress({
      text: rawText || rawHtml,
      hipaaOrConfidentialMode: true,
      workspaceLink: link,
      stagedActionCount: stagedCount,
      citationCount: input.citationCount,
    });
    const prefix = escHtml(p.text.slice(0, p.text.lastIndexOf(link)).trim());
    const subject =
      stagedCount > 0
        ? 'Mind Light: Items ready for review in your encrypted workspace'
        : 'Mind Light: Secure update ready in your encrypted workspace';
    return {
      subject,
      html: `<p>${prefix} <a href="${safeLink}">${safeLink}</a></p>`,
      text: p.text,
      redacted: true,
      pointerOnly: true,
      reasons: p.reasons,
    };
  }
  const subjectDlp = scrubTier2ChannelEgress({ text: input.subject, workspaceLink: link });
  const safeSubject = subjectDlp.pointerOnly
    ? 'Mind Light: Secure workspace update'
    : subjectDlp.redacted
      ? scrubInlineEgressTokens(input.subject).text
      : input.subject;
  const textDlp = scrubTier2ChannelEgress({
    text: rawText,
    workspaceLink: link,
    stagedActionCount: input.stagedActionCount,
    citationCount: input.citationCount,
  });
  const htmlPlain =
    rawHtml.length > 0
      ? scrubTier2ChannelEgress({ text: plainFromHtml(rawHtml), workspaceLink: link })
      : null;
  const htmlInline = rawHtml.length > 0 ? scrubInlineEgressTokens(rawHtml) : null;
  const reasons = [
    ...new Set([
      ...subjectDlp.reasons,
      ...textDlp.reasons,
      ...(htmlPlain?.reasons ?? []),
      ...(htmlInline?.reasons ?? []),
    ]),
  ];
  if (textDlp.pointerOnly || htmlPlain?.pointerOnly) {
    return {
      subject: safeSubject,
      html: `<p>Bulk contact details stay in your encrypted workspace: <a href="${safeLink}">${safeLink}</a></p>`,
      text: `Bulk contact details stay in your encrypted workspace: ${link}`,
      redacted: true,
      pointerOnly: true,
      reasons,
    };
  }
  if (reasons.length === 0) {
    return {
      subject: input.subject,
      html: rawHtml,
      text: rawText,
      redacted: false,
      pointerOnly: false,
      reasons: [],
    };
  }
  const notice = `Sensitive details stay in your encrypted workspace: ${link}`;
  const finalText = /mindlight\.studio/i.test(textDlp.text)
    ? textDlp.text
    : textDlp.text.trim().length > 0
      ? `${textDlp.text.trim()} ${notice}`
      : notice;
  const htmlNotice = `<p>Sensitive details stay in your encrypted workspace: <a href="${safeLink}">${safeLink}</a></p>`;
  const finalHtml =
    rawHtml.length === 0
      ? `<p>${escHtml(finalText)}</p>`
      : /mindlight\.studio/i.test(htmlInline?.text ?? '')
        ? (htmlInline?.text ?? '')
        : `${htmlInline?.text ?? ''}\n${htmlNotice}`;
  return {
    subject: safeSubject,
    html: finalHtml,
    text: finalText,
    redacted: true,
    pointerOnly: false,
    reasons,
  };
}
