/**
 * Phil high-stakes stage critic (Edge / Deno). Phil wave 2, item 3.
 *
 * Every action Phil proposes already waits for a person to approve it; nothing
 * here sends, pays or writes. What was missing is a second look BEFORE the
 * proposal reaches that person, on the three kinds where a wrong proposal is
 * expensive to approve by mistake:
 *
 *   money     amounts on allocations, payroll, bills, gifts, opportunities
 *   donor     creating a donor or constituent record
 *   outbound  anything a person outside the team will read (invites, messages)
 *
 * The critic is deterministic and reads only the arguments the model staged. It
 * returns one of three verdicts:
 *
 *   pass   nothing to say; the stage is exactly what it was before
 *   warn   staged, with notes the approver sees beside the proposal
 *   block  not staged; the model gets the notes back and must fix and re-stage
 *
 * Block is reserved for proposals that cannot be right: a negative, zero or
 * non-numeric amount, an amount with fractions of a cent, a malformed email, a
 * donor record with no name at all, or words still carrying a template
 * placeholder such as "[Donor Name]", or a gift or expense request with no amount
 * (`AMOUNT_REQUIRED`). Anything merely unusual (a very large amount, a gift dated
 * in the future, no amount on any other money write) warns. The domain rules
 * (money is positive and in cents, a donor has a name) are facts about nonprofit
 * records. The placeholder check compensates for a model output defect and is
 * declared in scripts/audit/shim_registry.json as `stage-critic-placeholder-check`.
 *
 * Behind `PHIL_STAGE_CRITIC` (DEFAULT OFF). Off, `critiqueStage` is never
 * called and every stage is exactly what it was.
 *
 * Pure: no I/O, no clock beyond the injected `now`, no `any`, no em dashes.
 */

export type StakesClass = 'money' | 'donor' | 'outbound';
export type CriticVerdict = 'pass' | 'warn' | 'block';

export interface CriticResult {
  verdict: CriticVerdict;
  stakes: StakesClass[];
  notes: string[];
}

/** The server flag. Not a secret, never `VITE_`-prefixed. */
export const PHIL_STAGE_CRITIC_FLAG = 'PHIL_STAGE_CRITIC' as const;

// WAVE4-COMPAT: remove in W4-C1
export const PHIL_V3_STAGE_CRITIC_FLAG = PHIL_STAGE_CRITIC_FLAG;

/** Above this an amount is unusual for a small or mid-size nonprofit and warns. */
export const LARGE_AMOUNT_USD = 1_000_000;

/**
 * Which capabilities carry which stakes. An allowlist on purpose: a capability
 * not named here is never critiqued, so a new write is reviewed into a class
 * rather than guessed at from its name.
 */
export const STAKES_BY_CAPABILITY: Readonly<Record<string, readonly StakesClass[]>> = {
  propose_grant_allocation: ['money'],
  payroll_allocate: ['money'],
  create_bill_in_quickbooks: ['money'],
  create_opportunity_in_salesforce: ['money', 'donor'],
  record_gift_in_bloomerang: ['money', 'donor'],
  'donor-add': ['money', 'donor'],
  expense_request_create: ['money'],
  create_constituent_in_salesforce: ['donor'],
  create_constituent_in_bloomerang: ['donor'],
  'team-invite': ['outbound'],
  draft_volunteer_confirmation: ['outbound'],
};

const AMOUNT_KEYS = ['amount', 'allocated_amount'] as const;
/** Amounts staged as integer cents (`amount_cents`), the unit the newer tools take. */
const CENTS_KEYS = ['amount_cents'] as const;
/**
 * Writes that record a figure and are wrong without one: a gift row or an expense
 * request saved with no amount. For these a missing amount blocks instead of warns.
 */
const AMOUNT_REQUIRED: ReadonlySet<string> = new Set(['donor-add', 'expense_request_create']);
const DONOR_NAME_KEYS = ['name', 'first_name', 'last_name', 'org_name'] as const;
const GIFT_LINK_KEYS = ['constituent_external_id', 'account_external_id'] as const;
const FUTURE_DATE_KEYS = ['received_date', 'txn_date', 'gift_date', 'expense_date'] as const;
const TEXT_KEYS = ['message', 'body', 'note', 'memo', 'description', 'name', 'title'] as const;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Template residue a person outside the team must never read: square or curly
 * bracketed slots, angle-bracket inserts, and the usual fill-me-in words.
 */
const PLACEHOLDER_RE =
  /(\[[^\]\n]{1,40}\]|\{\{[^}\n]{0,40}\}\}|<\s*(?:insert|name|donor|recipient)[^>\n]{0,30}>|\bTBD\b|\bXXX+\b|\blorem ipsum\b)/i;

/** The stakes a capability carries; empty when it is not high-stakes. */
export function stakesFor(capabilityName: string): readonly StakesClass[] {
  return STAKES_BY_CAPABILITY[capabilityName] ?? [];
}

/** A staged amount as a number; null when absent, NaN when present but unreadable. */
function asAmount(v: unknown): number | null {
  if (v === undefined || v === null) return null;
  if (typeof v === 'number') return v;
  if (typeof v === 'string') return v.trim() === '' ? Number.NaN : Number(v.replace(/[$,\s]/g, ''));
  return Number.NaN;
}

function textOf(v: unknown): string {
  return typeof v === 'string' ? v : '';
}

function checkAmount(label: string, raw: unknown, block: string[], warn: string[]): boolean {
  const n = asAmount(raw);
  if (n === null) return false;
  if (!Number.isFinite(n)) block.push(`${label} is not a number`);
  else if (n <= 0) block.push(`${label} must be more than zero (got ${n})`);
  else if (Math.abs(n * 100 - Math.round(n * 100)) > 1e-6) {
    block.push(`${label} has fractions of a cent (got ${n})`);
  } else if (n > LARGE_AMOUNT_USD) {
    warn.push(`${label} is $${n.toLocaleString('en-US')}, which is unusually large; confirm it`);
  }
  return true;
}

function checkCents(label: string, raw: unknown, block: string[], warn: string[]): boolean {
  if (raw === undefined || raw === null) return false;
  if (typeof raw !== 'number' || !Number.isSafeInteger(raw)) {
    block.push(`${label} must be a whole number of cents`);
  } else if (raw <= 0) {
    block.push(`${label} must be more than zero (got ${raw})`);
  } else if (raw > LARGE_AMOUNT_USD * 100) {
    const shown = (raw / 100).toLocaleString('en-US');
    warn.push(`${label} is $${shown}, which is unusually large; confirm it`);
  }
  return true;
}

function moneyChecks(
  args: Record<string, unknown>,
  block: string[],
  warn: string[],
  amountRequired: boolean,
): void {
  let sawAmount = false;
  for (const key of AMOUNT_KEYS) {
    if (checkAmount(key, args[key], block, warn)) sawAmount = true;
  }
  for (const key of CENTS_KEYS) {
    if (checkCents(key, args[key], block, warn)) sawAmount = true;
  }
  const lines = args.lines;
  if (Array.isArray(lines)) {
    lines.forEach((line, i) => {
      if (line && typeof line === 'object') {
        const amount = (line as Record<string, unknown>).amount;
        if (checkAmount(`line ${i + 1} amount`, amount, block, warn)) sawAmount = true;
      }
    });
  }
  if (sawAmount) return;
  if (amountRequired) block.push('no amount was given; ask for the amount before staging');
  else warn.push('no amount was given; the approver should check the figure');
}

function donorChecks(args: Record<string, unknown>, block: string[]): void {
  const hasName = DONOR_NAME_KEYS.some((k) => textOf(args[k]).trim().length > 0);
  const linksExisting = GIFT_LINK_KEYS.some((k) => textOf(args[k]).trim().length > 0);
  if (!hasName && !linksExisting) block.push('a donor record needs a name or an organization name');
}

function emailChecks(args: Record<string, unknown>, block: string[]): void {
  const v = textOf(args.email).trim();
  if (v && !EMAIL_RE.test(v)) block.push(`email "${v}" is not a valid email address`);
}

function placeholderChecks(args: Record<string, unknown>, block: string[]): void {
  for (const key of TEXT_KEYS) {
    const m = PLACEHOLDER_RE.exec(textOf(args[key]));
    if (m) block.push(`${key} still contains the placeholder "${m[0]}"; fill it in first`);
  }
}

function futureDateChecks(args: Record<string, unknown>, now: Date, warn: string[]): void {
  for (const key of FUTURE_DATE_KEYS) {
    const t = Date.parse(textOf(args[key]));
    if (!Number.isNaN(t) && t > now.getTime() + 24 * 3_600_000) {
      warn.push(`${key} is in the future; confirm the date`);
    }
  }
}

/**
 * Critique one staged action. A capability that is not high-stakes always
 * passes with no notes. Block notes come first, so the model reads what must
 * change before what to confirm.
 */
export function critiqueStage(
  capabilityName: string,
  args: Record<string, unknown>,
  now: Date = new Date(),
): CriticResult {
  const stakes = [...stakesFor(capabilityName)];
  if (stakes.length === 0) return { verdict: 'pass', stakes, notes: [] };
  const block: string[] = [];
  const warn: string[] = [];
  if (stakes.includes('money')) {
    moneyChecks(args, block, warn, AMOUNT_REQUIRED.has(capabilityName));
    futureDateChecks(args, now, warn);
  }
  if (stakes.includes('donor')) donorChecks(args, block);
  emailChecks(args, block);
  placeholderChecks(args, block);
  const verdict: CriticVerdict = block.length ? 'block' : warn.length ? 'warn' : 'pass';
  return { verdict, stakes, notes: [...block, ...warn] };
}

/** True when the flag is on ('1', 'true', 'on', any case). Default off. */
export function isStageCriticEnabled(
  env: (key: string) => string | undefined = (k) => Deno.env.get(k),
): boolean {
  // WAVE4-COMPAT: remove PHIL_V3_STAGE_CRITIC fallback in W4-C1
  const raw = (env(PHIL_STAGE_CRITIC_FLAG) ?? env('PHIL_V3_STAGE_CRITIC'))?.trim().toLowerCase();
  return raw === '1' || raw === 'true' || raw === 'on';
}
