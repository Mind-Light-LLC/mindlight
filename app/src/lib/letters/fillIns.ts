/**
 * Fill-ins and recipients for a Phil letter. Pure: no React, no I/O, no fetch.
 *
 * A letter goes out one of two ways, and they are the same pipeline at
 * different review depths:
 *
 *   one person  -> one rendered draft  -> read it -> queue
 *   many people -> N rendered drafts   -> read each one -> queue
 *
 * RENDERING HAPPENS HERE, BEFORE REVIEW. That is the load-bearing property, and
 * it is the same one `donor-mailers/mailerModel.ts` holds for the donor mailer:
 * the `mailer-send` handler renders nothing, so whatever an approver reads in
 * the queue is byte-for-byte what the recipient receives. A pipeline that
 * resolved fill-ins after approval would let an approver sign off on text that
 * nobody had seen.
 *
 * WHY THIS IS NOT `mailerModel.ts`. That module is the donor mailer's model and
 * its fields are giving history: `{{lifetime_total}}` and `{{last_gift_date}}`,
 * read off `totalGiven` and `lastGift`. A letter goes to board members,
 * volunteers, partners and funders too, and none of them have a gift record.
 * Reaching into `@features/donors` for it would also pull the whole donors
 * feature into Phil's bundle chunk, which is the trap recorded against
 * feature-barrel imports. Shared pure logic belongs in `src/lib/`, so it lives
 * here and the donor mailer keeps its own donor-shaped model.
 *
 * No `any`.
 */

/** Basic shape check; real deliverability is the mail provider's job. */
export const EMAIL_RE = /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/;

/**
 * Hard cap per send. Mirrors MAILER_MAX_RECIPIENTS in the send handler, which
 * enforces the same number server side and refuses the batch above it.
 */
export const MAX_RECIPIENTS = 50;

/** One person a letter is addressed to, plus whatever their fill-ins resolve to. */
export interface LetterRecipient {
  /** Display name. May be empty; the fallback is handled per field. */
  name: string;
  /** Resolution and message preparation normalize this address. */
  email: string;
  /** Per-recipient values keyed by fill-in id, e.g. `{ amount: '$250' }`. */
  values: Record<string, string>;
}

/** One fully rendered, reviewable message, in the shape the handler sends. */
export interface LetterMessage {
  to: string;
  name: string;
  subject: string;
  body: string;
}

/**
 * The fill-ins the composer offers.
 *
 * `first_name` and `name` are DERIVED from the recipient, so they resolve for
 * everyone with no extra typing. The rest are per-recipient values the user
 * supplies; each carries a neutral fallback so a rendered letter can never ship
 * a raw `{{token}}` to a real person.
 */
export const LETTER_FILL_INS = [
  { id: 'first_name', token: '{{first_name}}', label: 'First name', derived: true },
  { id: 'name', token: '{{name}}', label: 'Full name', derived: true },
  { id: 'organization', token: '{{organization}}', label: 'Their organization', derived: false },
  { id: 'amount', token: '{{amount}}', label: 'Gift amount', derived: false },
  { id: 'program', token: '{{program}}', label: 'Program', derived: false },
] as const;

/** Neutral text used when a recipient has no value for a fill-in. */
const FALLBACKS: Record<string, string> = {
  first_name: 'friend',
  name: 'friend',
  organization: 'your organization',
  amount: 'your gift',
  program: 'our work',
};

function firstNameOf(recipient: LetterRecipient): string {
  const explicit = (recipient.values.first_name || '').trim();
  if (explicit) return explicit;
  const fromName = (recipient.name || '').trim().split(/\s+/)[0] || '';
  return fromName || FALLBACKS.first_name;
}

const tokensIn = (text: string): string[] => text.match(/\{\{[^{}]*\}\}/g) ?? [];

/**
 * Resolve every known fill-in against one recipient. Unknown `{{tokens}}` are
 * left exactly as written, so a typo stays visible in review rather than
 * silently vanishing from the letter.
 */
export function renderFillIns(template: string, recipient: LetterRecipient): string {
  const values = new Map<string, string>();
  for (const field of LETTER_FILL_INS) {
    let value: string;
    if (field.id === 'first_name') {
      value = firstNameOf(recipient);
    } else if (field.id === 'name') {
      value = (recipient.name || '').trim() || FALLBACKS.name;
    } else {
      value = (recipient.values[field.id] || '').trim() || FALLBACKS[field.id];
    }
    values.set(field.token, value);
  }
  return template.replace(/\{\{[^{}]*\}\}/g, (token) => values.get(token) ?? token);
}

/** Every `{{token}}` in the template that no fill-in will resolve. */
export function unknownTokens(template: string): string[] {
  const known = new Set<string>(LETTER_FILL_INS.map((f) => f.token));
  const found = tokensIn(template);
  return [...new Set(found.filter((token) => !known.has(token)))];
}

function recipientFields(line: string): string[] | null {
  const fields: string[] = [];
  let field = '';
  let quoted = false;
  let closed = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (quoted) {
      if (char !== '"') field += char;
      else if (line[i + 1] === '"') {
        field += '"';
        i += 1;
      } else {
        quoted = false;
        closed = true;
      }
    } else if (char === ',' || char === '\t') {
      fields.push(field.trim());
      field = '';
      closed = false;
    } else if (char === '"') {
      if (field.trim() || closed) return null;
      quoted = true;
    } else {
      if (closed && char.trim()) return null;
      field += char;
    }
  }
  if (quoted) return null;
  return [...fields, field.trim()];
}

const containsEmail = (text: string): boolean =>
  text.split(/[\s<>,;"]+/).some((part) => EMAIL_RE.test(part));

/**
 * Parse a pasted recipient list. One person per line, in any of the three
 * shapes people actually paste out of a spreadsheet or an address book:
 *
 *   Ada Lovelace <ada@example.org>
 *   Ada Lovelace, ada@example.org
 *   ada@example.org
 *
 * Anything unparseable is returned in `rejected` with its original line, so the
 * surface can show which rows it could not read instead of dropping them
 * silently. Commas and tabs are both accepted as the separator, so a CSV column
 * pair and a tab-separated paste both work.
 */
export function parseRecipients(text: string): {
  recipients: LetterRecipient[];
  rejected: string[];
} {
  const recipients: LetterRecipient[] = [];
  const rejected: string[] = [];

  for (const rawLine of (text || '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line.length === 0) continue;

    const angled = line.match(/^([^<>]*)<\s*([^<>\s]+)\s*>$/);
    if (angled) {
      const email = angled[2].trim();
      const name = angled[1].trim().replace(/,$/, '').trim();
      const names = name.startsWith('"') ? recipientFields(name) : [name];
      if (EMAIL_RE.test(email) && names?.length === 1 && !containsEmail(names[0])) {
        recipients.push({
          name: names[0],
          email,
          values: {},
        });
        continue;
      }
      rejected.push(line);
      continue;
    }

    const parts = recipientFields(line)?.filter((part) => part.length > 0);
    const emails = parts?.filter((part) => EMAIL_RE.test(part));
    if (parts && emails?.length === 1) {
      const emailPart = emails[0];
      const name = parts.filter((part) => part !== emailPart).join(' ');
      if (!containsEmail(name)) {
        recipients.push({ name, email: emailPart, values: {} });
        continue;
      }
    }

    rejected.push(line);
  }

  return { recipients, rejected };
}

export interface ResolvedRecipients {
  /** Deduped by lowercased address, first occurrence wins. */
  eligible: LetterRecipient[];
  /** Parsed but unreachable: no valid address. Shown, never sent. */
  excluded: LetterRecipient[];
}

/**
 * Narrow a recipient list to who can actually be written to. Everyone else is
 * returned in `excluded` so the surface can say honestly who a letter cannot
 * reach rather than quietly shrinking the count.
 */
export function resolveRecipients(list: LetterRecipient[]): ResolvedRecipients {
  const eligible: LetterRecipient[] = [];
  const excluded: LetterRecipient[] = [];
  const seen = new Set<string>();

  for (const recipient of list || []) {
    const email = (recipient.email || '').trim().toLowerCase();
    if (!EMAIL_RE.test(email)) {
      excluded.push(recipient);
      continue;
    }
    if (seen.has(email)) continue;
    seen.add(email);
    eligible.push({ ...recipient, email });
  }

  return { eligible, excluded };
}

/**
 * Render the reviewed list into the exact messages the handler will send.
 * Callers are expected to have applied `resolveRecipients` and any manual
 * removals first.
 */
export function buildLetterMessages(
  recipients: LetterRecipient[],
  subjectTemplate: string,
  bodyTemplate: string,
): LetterMessage[] {
  return recipients.map((recipient) => ({
    to: (recipient.email || '').trim().toLowerCase(),
    name: (recipient.name || '').trim(),
    subject: renderFillIns(subjectTemplate.trim(), recipient),
    body: renderFillIns(bodyTemplate, recipient),
  }));
}

/**
 * Everything standing between this draft and the queue, in the user's words.
 * An empty array means it is ready to send.
 */
export function draftProblems(
  recipients: LetterRecipient[],
  subjectTemplate: string,
  bodyTemplate: string,
): string[] {
  const problems: string[] = [];
  if (recipients.length === 0) problems.push('No one is on the list yet.');
  if (recipients.length > MAX_RECIPIENTS) {
    problems.push(
      `${recipients.length} people are on the list. The cap is ${MAX_RECIPIENTS} per send, so split the list and queue it again.`,
    );
  }
  if (!subjectTemplate.trim()) problems.push('The subject line is empty.');
  if (!bodyTemplate.trim()) problems.push('The letter is empty.');

  const unresolved = [
    ...new Set([
      ...unknownTokens(`${subjectTemplate}\n${bodyTemplate}`),
      ...buildLetterMessages(recipients, subjectTemplate, bodyTemplate).flatMap((message) =>
        tokensIn(`${message.subject}\n${message.body}`),
      ),
    ]),
  ];
  if (unresolved.length > 0) {
    problems.push(`The draft contains unresolved fill-ins: ${unresolved.join(', ')}.`);
  }

  return problems;
}
