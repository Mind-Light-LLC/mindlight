/**
 * Deterministic Eligibility Fit Check rules (Edge / Deno runtime).
 * No `any`, no em dashes.
 */

import type { FitCheckOrgContext, FitCheckRfpContext } from './grantFitCheck.ts';

export type { FitCheckOrgContext, FitCheckRfpContext } from './grantFitCheck.ts';

export type FitCheckRuleId =
  | 'audit_required'
  | 'match_required'
  | 'tax_status_501c3'
  | 'geography'
  | 'budget_threshold'
  | 'deadline_expired'
  | 'program_area';

export type FitCheckStatus = 'pass' | 'no_go' | 'needs_info';

export interface FitCheckReason {
  ruleId: FitCheckRuleId;
  isHardBlocker: boolean;
  status: FitCheckStatus;
  headline: string;
  detail: string;
  rfpCitation: string | null;
  orgCitation: string | null;
  missingFactKey?: string;
}

export interface FitCheckRuleContext {
  org: FitCheckOrgContext;
  rfp: FitCheckRfpContext;
}

export type FitCheckRuleEvaluator = (ctx: FitCheckRuleContext) => FitCheckReason;

const STATE_PAIRS =
  'district of columbia:DC|north carolina:NC|north dakota:ND|new hampshire:NH|rhode island:RI|south carolina:SC|south dakota:SD|west virginia:WV|connecticut:CT|massachusetts:MA|mississippi:MS|pennsylvania:PA|puerto rico:PR|california:CA|new jersey:NJ|new mexico:NM|washington:WA|louisiana:LA|minnesota:MN|tennessee:TN|wisconsin:WI|arkansas:AR|colorado:CO|delaware:DE|illinois:IL|kentucky:KY|maryland:MD|michigan:MI|missouri:MO|nebraska:NE|new york:NY|oklahoma:OK|virginia:VA|alabama:AL|arizona:AZ|florida:FL|georgia:GA|indiana:IN|montana:MT|vermont:VT|wyoming:WY|alaska:AK|hawaii:HI|kansas:KS|nevada:NV|oregon:OR|idaho:ID|maine:ME|texas:TX|iowa:IA|ohio:OH|utah:UT';
const STATES = Object.fromEntries(
  STATE_PAIRS.split('|').map((p) => p.split(':') as [string, string]),
);
const ABBRS = new Set(Object.values(STATES));
const NAMES_RE = new RegExp(`\\b(${Object.keys(STATES).join('|')})\\b`, 'i');
const ABBRS_RE = new RegExp(`\\b(${Array.from(ABBRS).join('|')})\\b`);
const NS = 'all|all states|national|nationwide|us|u.s.|usa|united states';
const NAT_SCOPE = new Set(NS.split('|'));
const SW =
  'and|the|for|with|that|this|from|into|program|programs|services|service|community|support|grant|grants';
const STOP = new Set(SW.split('|'));
const usd = (n: number) => Math.round(n).toLocaleString('en-US');
const normCity = (s?: string | null) =>
  (s ?? '')
    .toLowerCase()
    .replace(/^\s*city of\s+|\s+/g, ' ')
    .trim() || null;
const isNum = (v?: number | null): v is number => typeof v === 'number' && Number.isFinite(v);
const trimArr = (xs?: string[] | null) => (xs ?? []).map((s) => s.trim()).filter(Boolean);

const mk = (ruleId: FitCheckRuleId, rfpCitation: string | null, isHardBlocker = true) => {
  const out =
    (status: FitCheckStatus) =>
    (h: string, d: string, oc: string | null = null, k?: string): FitCheckReason => ({
      ruleId,
      isHardBlocker,
      status,
      headline: h,
      detail: d,
      rfpCitation,
      orgCitation: oc,
      ...(k ? { missingFactKey: k } : {}),
    });
  return { ok: out('pass'), no: out('no_go'), ask: out('needs_info') };
};

export function normalizeStateCode(raw?: string | null): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().toLowerCase().replace(/[.,]/g, '');
  if (!cleaned) return null;
  if (ABBRS.has(cleaned.toUpperCase())) return cleaned.toUpperCase();
  if (STATES[cleaned]) return STATES[cleaned];
  if (/\bwashington\s+d\s*c\b/.test(cleaned)) return 'DC';
  const nm = cleaned.match(NAMES_RE);
  return nm ? (STATES[nm[1].toLowerCase()] ?? null) : (raw.match(ABBRS_RE)?.[1] ?? null);
}

export function evaluateAuditRequiredRule({ org, rfp }: FitCheckRuleContext): FitCheckReason {
  const req = rfp.requiresIndependentAudit === true;
  const f = mk('audit_required', rfp.auditCitation ?? (req ? 'RFP requires audit' : null));
  if (!req) return f.ok('No audit required', 'No mandatory audit in RFP.');
  if (org.hasIndependentAudit === true)
    return f.ok('Audit confirmed', 'Independent audit on file.', org.auditCitation ?? 'Confirmed');
  if (org.hasIndependentAudit === false)
    return f.no('Audit unavailable', 'Org has no independent audit.', org.auditCitation ?? 'None');
  return f.ask('Confirm audit status', 'No audit status found.', null, 'has_independent_audit');
}

export function evaluateMatchRequiredRule({ org, rfp }: FitCheckRuleContext): FitCheckReason {
  const pos = (v?: number | null) => (isNum(v) && v > 0 ? v : null);
  const [mr, aw] = [pos(rfp.matchRatio), pos(rfp.requestedAwardAmount)];
  const req = pos(rfp.requiredMatchDollars) ?? (mr && aw ? Math.round(aw * mr) : null);
  const need = rfp.requiresMatch === true || Boolean(req || mr);
  const rCit = req ? `RFP requires $${usd(req)} match` : need ? 'RFP requires match' : null;
  const f = mk('match_required', rfp.matchCitation ?? rCit);
  if (!need) return f.ok('No match required', 'No match requirement detected.');
  if (org.canMeetMatch === true) return f.ok('Match confirmed', 'Confirmed match.', 'Confirmed');
  if (org.canMeetMatch === false) return f.no('Cannot meet match', 'Org cannot match.', 'No match');
  const bal = org.unrestrictedFundsBalance;
  if (!isNum(bal))
    return f.ask('Confirm match capacity', 'No match capacity found.', null, 'match_capacity');
  const oc = `Unrestricted funds: $${usd(bal)}`;
  if (!req) {
    return bal <= 0
      ? f.no('No unrestricted funds', 'Active unrestricted balance is $0.', oc)
      : f.ask('Confirm match dollars', `Balance: $${usd(bal)} on hand.`, oc, 'match_capacity');
  }
  const ok = bal >= req;
  const d = `Unrestricted $${usd(bal)} ${ok ? 'covers' : 'below'} $${usd(req)} match.`;
  const hd = ok ? 'Unrestricted funds cover match' : 'Insufficient unrestricted funds';
  return ok ? f.ok(hd, d, oc) : f.no(hd, d, oc);
}

function classifyTax(tax: string, sub: string): '3' | 'other' | 'unknown' {
  const s = `${tax} ${sub}`.toLowerCase();
  const c = s.match(/501\s*\(?\s*c\s*\)?\s*\(?\s*(\d+)\b/);
  const n = sub.trim().replace(/^0+/, '');
  const non =
    /\b(for[_ -]?profit|llc|c[_ -]?corp|s[_ -]?corp|sole[_ -]?proprietor|government|municipal|individual|tribal)\b/;
  if ((c && c[1] !== '3') || (/^\d+$/.test(n) && n !== '3') || non.test(s)) return 'other';
  const hit = /501\s*\(?\s*c\s*\)?\s*\(?\s*3\s*\)?(?!\d)|501c3\b|public[_ ]charity/.test(s);
  return hit || n === '3' ? '3' : 'unknown';
}

export function evaluateTaxStatus501c3Rule({ org, rfp }: FitCheckRuleContext): FitCheckReason {
  const allowed = trimArr(rfp.allowedTaxStatuses);
  const need = rfp.requires501c3 === true || allowed.length > 0;
  const fb = allowed.length ? `Eligible: ${allowed.join(', ')}` : 'RFP requires 501(c)(3)';
  const f = mk('tax_status_501c3', rfp.taxStatusCitation ?? (need ? fb : null));
  if (!need) return f.ok('No tax restriction', 'No tax status restriction.');
  const [tax, sub] = [org.taxStatus?.trim() ?? '', org.irsSubsection?.trim() ?? ''];
  if (!tax && !sub)
    return f.ask('Confirm 501(c)(3) status', 'Tax classification missing.', null, 'tax_status');
  const citO = sub ? `Tax: ${tax || 'unspecified'} (subsection ${sub})` : `Tax: ${tax}`;
  const kind = classifyTax(tax, sub);
  const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, '');
  const match = (a: string) => (kind === '3' && norm(a).includes('501c3')) || norm(a) === norm(tax);
  const ok = allowed.some(match);
  if (ok || (rfp.requires501c3 === true && kind === '3'))
    return f.ok('Tax status confirmed', 'Meets RFP tax requirement.', citO);
  if (kind === 'other' || (allowed.length > 0 && kind === '3' && !ok))
    return f.no('Tax status ineligible', `${citO} is ineligible.`, citO);
  return f.ask('Confirm IRS subsection', `${tax} unconfirmed as 501(c)(3).`, citO, 'tax_status');
}

export function evaluateGeographyRule({ org, rfp }: FitCheckRuleContext): FitCheckReason {
  const rawS = trimArr(rfp.eligibleStates).filter((s) => !NAT_SCOPE.has(s.toLowerCase()));
  const states = rawS.map((s) => normalizeStateCode(s) ?? s.toUpperCase());
  const cities = trimArr(rfp.eligibleCities).map(normCity).filter(Boolean) as string[];
  const list = [...cities, ...states].join(', ');
  const f = mk('geography', rfp.geographyCitation ?? (list ? `Eligible: ${list}` : null));
  const loc = org.state ? `Location: ${[org.city, org.state].filter(Boolean).join(', ')}` : null;
  if (!states.length && !cities.length)
    return f.ok('No geography restriction', 'Open location.', loc);
  const prefLoc = trimArr(org.preferredLocations).find((l) => normalizeStateCode(l));
  const st =
    normalizeStateCode(org.state) ??
    (org.state?.trim().toUpperCase() || null) ??
    normalizeStateCode(prefLoc);
  const ct = normCity(org.city);
  const citO = [org.city, st].filter(Boolean).join(', ') || null;
  if (states.length && !st)
    return f.ask('Confirm org state', `RFP requires ${states.join(', ')}.`, citO, 'org_state');
  if (states.length && st && !states.includes(st))
    return f.no('State ineligible', `Org in ${st}, outside ${states.join(', ')}.`, citO);
  if (cities.length && !ct)
    return f.ask('Confirm org city', `RFP requires ${cities.join(', ')}.`, citO, 'org_city');
  if (cities.length && ct && !cities.includes(ct))
    return f.no('City ineligible', `City ${org.city} outside eligible list.`, citO);
  return f.ok('Geography eligible', `Location ${citO} is eligible.`, citO);
}

export function evaluateBudgetThresholdRule({ org, rfp }: FitCheckRuleContext): FitCheckReason {
  const [hasMin, hasMax] = [isNum(rfp.minOperatingBudget), isNum(rfp.maxOperatingBudget)];
  const lo = hasMin ? `min $${usd(rfp.minOperatingBudget!)}` : '';
  const hi = hasMax ? `max $${usd(rfp.maxOperatingBudget!)}` : '';
  const bounds = [lo, hi].filter(Boolean).join(', ');
  const fb = bounds ? `Operating budget: ${bounds}` : null;
  const f = mk('budget_threshold', rfp.budgetCitation ?? fb);
  if (!bounds) return f.ok('No budget threshold', 'No budget bounds.');
  const b = org.confirmedOperatingBudget;
  if (isNum(b)) {
    const bad = (hasMin && b < rfp.minOperatingBudget!) || (hasMax && b > rfp.maxOperatingBudget!);
    const d = `Budget $${usd(b)} vs ${bounds}.`;
    const oc = `Confirmed budget: $${usd(b)}`;
    return bad ? f.no('Budget outside bounds', d, oc) : f.ok('Budget within bounds', d, oc);
  }
  const f990 = org.form990AnnualRevenue;
  const k = 'confirmed_operating_budget';
  if (isNum(f990)) {
    const yr = org.form990FiscalYear ? String(org.form990FiscalYear) : 'year unknown';
    const d = `Only Form 990 ($${usd(f990)}, ${yr}) found; confirm budget for ${bounds}.`;
    const oc = `Form 990 tax year ${yr}: $${usd(f990)}`;
    return f.ask('Confirm operating budget (Form 990 lag)', d, oc, k);
  }
  return f.ask('Operating budget required', `RFP requires ${bounds}.`, null, k);
}

export function evaluateDeadlineExpiredRule({ rfp }: FitCheckRuleContext): FitCheckReason {
  const raw = rfp.applicationDeadline?.trim() ?? '';
  const rolling = !raw || /\b(rolling|ongoing|continuous)\b/i.test(raw);
  const f = mk('deadline_expired', rfp.deadlineCitation ?? (raw ? `Deadline: ${raw}` : null));
  if (rolling)
    return f.ok(raw ? 'Rolling deadline open' : 'No expired deadline', raw || 'No deadline.');
  const isIso = /^\d{4}-\d{2}-\d{2}$/.test(raw);
  let endMs = isIso ? Date.parse(`${raw}T23:59:59.999Z`) : Date.parse(raw);
  if (Number.isNaN(endMs)) return f.ask('Verify deadline date', `Could not parse "${raw}".`);
  if (!isIso && !/\d:\d\d/.test(raw)) {
    const d = new Date(endMs);
    endMs = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
  }
  const nMs =
    rfp.nowIso && !Number.isNaN(Date.parse(rfp.nowIso)) ? Date.parse(rfp.nowIso) : Date.now();
  const today = new Date(nMs).toISOString().slice(0, 10);
  const oc = `Evaluated ${today}`;
  return nMs > endMs
    ? f.no('Deadline expired', `Deadline ${raw} passed before ${today}.`, oc)
    : f.ok('Deadline open', `Deadline ${raw} active on ${today}.`, oc);
}

const tok = (xs: string[]) =>
  xs
    .join(' ')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((p) => p.length >= 3 && !STOP.has(p));

export function evaluateProgramAreaRule({ org, rfp }: FitCheckRuleContext): FitCheckReason {
  const focus = trimArr(rfp.focusAreas);
  const rc = rfp.programAreaCitation ?? (focus[0] ? `Focus: ${focus.join(', ')}` : null);
  const f = mk('program_area', rc, false);
  if (!focus.length) return f.ok('No program restriction', 'No focus limit.');
  const kw = trimArr(org.programKeywords);
  if (!kw.length)
    return f.ask('Add programs to verify fit', 'No active programs.', null, 'programs');
  const orgSet = new Set(tok(kw));
  const shared = Array.from(new Set(tok(focus))).filter((t) => orgSet.has(t));
  const oc = `Org programs: ${kw.slice(0, 6).join(', ')}`;
  return shared.length > 0
    ? f.ok('Programs align with RFP', `Shared focus: ${shared.slice(0, 5).join(', ')}.`, oc)
    : f.no('Program areas misaligned (soft)', `Org differs from ${focus.join(', ')}.`, oc);
}

export const FIT_CHECK_RULE_EVALUATORS: readonly FitCheckRuleEvaluator[] = [
  evaluateAuditRequiredRule,
  evaluateMatchRequiredRule,
  evaluateTaxStatus501c3Rule,
  evaluateGeographyRule,
  evaluateBudgetThresholdRule,
  evaluateDeadlineExpiredRule,
  evaluateProgramAreaRule,
];
