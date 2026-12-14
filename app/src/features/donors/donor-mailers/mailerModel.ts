/**
 * Pure model for the donor Mailers surface. No React, no fetches.
 *
 * A mailer is: an AUDIENCE (a saved segment or an attention bucket), one
 * MESSAGE with merge fields, and a REVIEW of every rendered recipient before
 * anything is queued. Rendering happens HERE, at review time, so the payload
 * the approver reads in Sent & Pending is byte-for-byte what each donor
 * receives; the `mailer-send` handler renders nothing.
 */

/** Basic shape check; real deliverability is the mail provider's job. */
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Hard cap per mailer; mirrors MAILER_MAX_RECIPIENTS in the send handler. */
export const MAILER_MAX_RECIPIENTS = 50;

/** The donor fields the mailer reads (superset-tolerant of directory donors). */
export interface MailerDonor {
  id?: unknown;
  name?: string;
  firstName?: string;
  email?: string;
  totalGiven?: number;
  giftCount?: number;
  lastGift?: string | null;
  [key: string]: unknown;
}

/** One fully rendered, reviewable message. */
export interface MailerMessage {
  to: string;
  name: string;
  subject: string;
  body: string;
}

export interface ResolvedAudience {
  /** Deduped (by email) donors with a sendable address. */
  eligible: MailerDonor[];
  /** Donors matched by the audience but unreachable (no valid email). */
  excluded: MailerDonor[];
}

/**
 * Merge fields the composer offers. Every token resolves for every donor (a
 * donor with no usable value gets the neutral fallback), so a rendered message
 * can never leak a raw `{{token}}`.
 */
export const MERGE_FIELDS = [
  { token: '{{first_name}}', label: 'First name' },
  { token: '{{name}}', label: 'Full name' },
  { token: '{{lifetime_total}}', label: 'Lifetime giving' },
  { token: '{{last_gift_date}}', label: 'Last gift date' },
] as const;

const money = (n: number): string => `$${Math.round(n || 0).toLocaleString()}`;

function firstNameOf(donor: MailerDonor): string {
  const explicit = (donor.firstName || '').trim();
  if (explicit) return explicit;
  const fromName = (donor.name || '').trim().split(/\s+/)[0] || '';
  return fromName || 'friend';
}

function lastGiftDateOf(donor: MailerDonor): string {
  if (!donor.lastGift) return 'your last gift';
  const t = new Date(donor.lastGift);
  if (Number.isNaN(t.getTime())) return 'your last gift';
  return t.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
}

/** Replace every occurrence (lib target predates String.replaceAll). */
const swap = (text: string, token: string, value: string): string => text.split(token).join(value);

/** Resolve every merge token against one donor. Unknown tokens are left as-is. */
export function renderMergeFields(template: string, donor: MailerDonor): string {
  let out = swap(template, '{{first_name}}', firstNameOf(donor));
  out = swap(out, '{{name}}', (donor.name || '').trim() || 'friend');
  out = swap(out, '{{lifetime_total}}', money(donor.totalGiven ?? 0));
  return swap(out, '{{last_gift_date}}', lastGiftDateOf(donor));
}

/**
 * Narrow an audience's donors to sendable recipients: valid email, deduped by
 * normalized address (the first occurrence wins). Everyone else is returned in
 * `excluded` so the surface can say honestly who a mailer cannot reach.
 */
export function resolveRecipients(donors: MailerDonor[]): ResolvedAudience {
  const eligible: MailerDonor[] = [];
  const excluded: MailerDonor[] = [];
  const seen = new Set<string>();
  for (const donor of donors || []) {
    const email = (donor.email || '').trim().toLowerCase();
    if (!EMAIL_RE.test(email)) {
      excluded.push(donor);
      continue;
    }
    if (seen.has(email)) continue;
    seen.add(email);
    eligible.push(donor);
  }
  return { eligible, excluded };
}

/**
 * Render the reviewed audience into the exact messages the handler will send.
 * Assumes callers already applied `resolveRecipients` and any manual excludes.
 */
export function buildMessages(
  recipients: MailerDonor[],
  subjectTemplate: string,
  bodyTemplate: string,
): MailerMessage[] {
  return recipients.map((donor) => ({
    to: (donor.email || '').trim(),
    name: (donor.name || '').trim(),
    subject: renderMergeFields(subjectTemplate.trim(), donor),
    body: renderMergeFields(bodyTemplate, donor),
  }));
}

/** A mailer draft is queueable when every hard requirement is met. */
export function draftProblems(
  recipients: MailerDonor[],
  subjectTemplate: string,
  bodyTemplate: string,
): string[] {
  const problems: string[] = [];
  if (recipients.length === 0) problems.push('No reachable recipients are selected.');
  if (recipients.length > MAILER_MAX_RECIPIENTS)
    problems.push(
      `${recipients.length} recipients selected; the cap is ${MAILER_MAX_RECIPIENTS} per mailer.`,
    );
  if (!subjectTemplate.trim()) problems.push('The subject line is empty.');
  if (!bodyTemplate.trim()) problems.push('The message body is empty.');
  return problems;
}
