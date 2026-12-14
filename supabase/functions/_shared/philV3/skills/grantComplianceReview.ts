/** Pure deterministic pre-submit grant compliance evaluator (no I/O, no `any`). */
import type { PhilV3Citation } from '../citation.ts';
import { countWords, extractMissingFactPlaceholders } from './grantDraftPlaceholders.ts';
import type { ApplicationRubricGrade, ScoringCriterion } from './grantRubricGrader.ts';
import { gradeApplicationAgainstRubric } from './grantRubricGrader.ts';
export type { ApplicationRubricGrade };

export type GrantComplianceBlockerCode =
  | 'missing_required_section'
  | 'over_word_limit'
  | 'over_char_limit'
  | 'over_page_limit'
  | 'unresolved_missing_fact'
  | 'missing_required_attachment'
  | 'deadline_expired'
  | 'budget_amount_violation';

export interface GrantComplianceBlocker {
  code: GrantComplianceBlockerCode;
  targetId: string;
  detail: string;
}

export interface ComplianceSectionInput {
  id: string;
  title: string;
  questionText?: string | null;
  draftContent?: string | null;
  wordLimit?: number | null;
  charLimit?: number | null;
  pageLimit?: number | null;
  sourceContext?: string | null;
  citations?: readonly PhilV3Citation[];
  inlineCitationsStripped?: boolean;
}

export interface ComplianceBudgetTableInput {
  id?: string;
  title?: string | null;
  templateKey?: string | null;
  columns?: unknown;
  rows?: unknown;
}

export interface ComplianceApprovalStatus {
  approved: boolean;
  approvedByUser: string | null;
  approvedAt: string | null;
}

export interface GrantComplianceReviewInput {
  sections?: readonly ComplianceSectionInput[];
  questionAnswers?: Record<string, { content?: string } | string>;
  documentChecklist?: unknown;
  solicitationParsed?: unknown;
  opportunityDeadline?: string | null;
  awardMin?: number | null;
  awardMax?: number | null;
  requiredDocuments?: unknown;
  amountRequested?: number | null;
  budgetTables?: readonly ComplianceBudgetTableInput[];
  approvedByUser?: string | null;
  approvedAt?: string | null;
  nowIso?: string;
}

export interface GrantComplianceReviewResult {
  compliant: boolean;
  blockers: GrantComplianceBlocker[];
  rubricGrade: ApplicationRubricGrade | null;
  approvalStatus: ComplianceApprovalStatus;
  checkedSections: number;
}

type Rec = Record<string, unknown>;
type Unit = {
  id: string;
  label: string;
  text: string;
  w?: number | null;
  c?: number | null;
  p?: number | null;
  s?: ComplianceSectionInput | null;
};

const DONE_RE = /^(?:complete(?:d)?|done|attached|ready|uploaded|checked|verified|submitted)$/i;
const REQ_RE =
  /\b(?:request(?:ing|ed|s)?|seeking|apply(?:ing)?\s+for|(?:grant|funding|budget)\s+request(?:\s+of)?|amount\s+requested)\s*(?:of|for|:|is|=)?\s*\$((?:[0-9]{1,3}(?:,[0-9]{3})+|[0-9]+)(?:\.[0-9]{1,2})?)\b|\$((?:[0-9]{1,3}(?:,[0-9]{3})+|[0-9]+)(?:\.[0-9]{1,2})?)\s+(?:grant\s+request|funding\s+request|requested\s+from|in\s+grant\s+funding)\b/gi;
const BUD_KEY_RE =
  /^(?:requested|grant_requested|amount_requested|requested_amount|grant_request|request)$/i;
const BUD_FALLBACK_RE = /(?:total|amount|cost|budget|salary)/i;

const rec = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Rec) : null);
const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
const key = (v: string) =>
  v
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
const pS = (r: Rec | null, ...ks: string[]) => ks.map((k) => str(r?.[k])).find(Boolean) ?? null;
const qaTxt = (v: { content?: string } | string | undefined) =>
  typeof v === 'string' ? v.trim() : typeof v?.content === 'string' ? v.content.trim() : '';
const num = (v: unknown): number | null => {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  const s = typeof v === 'string' ? v.replace(/[$,\s%]/g, '') : '';
  const n = /^-?\d+(?:\.\d+)?$/.test(s) ? Number(s) : NaN;
  return Number.isFinite(n) ? n : null;
};
const pN = (r: Rec | null, ...ks: string[]) =>
  ks.map((k) => num(r?.[k])).find((n) => n !== null) ?? null;

function parseRfp(input: GrantComplianceReviewInput) {
  const sol = rec(input.solicitationParsed);
  const rfp = rec(sol?.rfp_intake) ?? sol;
  const tl = rec(rfp?.deadline) ?? rec(sol?.timeline);
  const fin = rec(rfp?.awardRange) ?? rec(sol?.financials);
  const dl = pS(tl, 'submissionDeadline', 'submission_deadline', 'application_deadline');
  const deadline = dl ?? str(sol?.deadline) ?? str(input.opportunityDeadline);
  const min = pN(fin, 'amountMin', 'amount_min', 'award_floor', 'min_award') ?? num(input.awardMin);
  // prettier-ignore
  const max = pN(fin, 'amountMax', 'amount_max', 'award_ceiling', 'budget_limit') ?? num(input.awardMax);
  const rawSecs = rfp?.requiredSections ?? rfp?.required_sections;
  // prettier-ignore
  const reqSections = (Array.isArray(rawSecs) ? rawSecs : []).flatMap((e, i) => {
    const r = rec(e), title = pS(r, 'title', 'section_name', 'name') ?? str(e);
    return title ? [{ id: str(r?.id) ?? `req-${i + 1}`, title, req: r?.required !== false, w: pN(r, 'wordLimit', 'word_limit'), c: pN(r, 'charLimit', 'char_limit'), p: pN(r, 'pageLimit', 'page_limit') }] : [];
  });
  const reqDocs: string[] = [];
  const seen = new Set<string>();
  for (const list of [rfp?.attachments, sol?.required_documents, input.requiredDocuments]) {
    for (const item of Array.isArray(list) ? list : []) {
      const r = rec(item);
      // prettier-ignore
      const name = r?.required === false ? null : (pS(r, 'name', 'document_name', 'title') ?? str(item));
      if (name && !seen.has(key(name))) {
        seen.add(key(name));
        reqDocs.push(name);
      }
    }
  }
  const rawCrit = rfp?.scoringCriteria ?? sol?.evaluation_criteria ?? rfp?.evaluation_criteria;
  // prettier-ignore
  const criteria: ScoringCriterion[] = (Array.isArray(rawCrit) ? rawCrit : []).flatMap((e, i) => {
    const r = rec(e), crit = pS(r, 'criterion', 'name', 'title');
    if (!r || !crit) return [];
    const w = num(r.weight), pct = typeof r.weight === 'string' && r.weight.includes('%');
    return [{ id: str(r.id) ?? `c-${i + 1}`, criterion: crit, weight: w === null ? null : pct || w > 1 ? w / 100 : w, maxPoints: pN(r, 'maxPoints', 'max_points', 'points') ?? (w && w > 1 ? w : null), description: pS(r, 'description', 'details') ?? '' }];
  });
  return { deadline, min, max, reqSections, reqDocs, criteria };
}

function completedDocs(raw: unknown): Set<string> {
  const done = new Set<string>();
  // prettier-ignore
  const ok = (r: Rec) => DONE_RE.test(str(r.status) ?? '') || Boolean(r.checked === true || r.completed === true || r.attached === true || r.uploaded === true || str(r.file_url ?? r.fileUrl));
  if (Array.isArray(raw)) {
    for (const item of raw) {
      const r = rec(item);
      // prettier-ignore
      if (r && ok(r)) [r.name, r.document_name, r.title, r.id].forEach((v) => { const s = str(v); if (s) done.add(key(s)); });
    }
  } else if (rec(raw)) {
    for (const [k, v] of Object.entries(rec(raw)!)) {
      const r = rec(v);
      // prettier-ignore
      if (v === true || (typeof v === 'string' && DONE_RE.test(v.trim())) || (r && ok(r))) done.add(key(k));
    }
  }
  return done;
}

function sumBudget(tables: readonly ComplianceBudgetTableInput[] | undefined): number | null {
  let total = 0;
  let hasVal = false;
  for (const t of tables ?? []) {
    if ((t.templateKey ?? '').toLowerCase() === 'attachment') continue;
    // prettier-ignore
    const cols = Array.isArray(t.columns) ? t.columns.map(rec).filter((c): c is Rec => Boolean(c)) : [];
    const ks = cols.map((c) => str(c.key) ?? '');
    // prettier-ignore
    const k = ks.find((x) => BUD_KEY_RE.test(x)) ?? ks.find((x, i) => cols[i]?.totals === true && !/match|in_kind/i.test(x)) ?? ks.find((x) => BUD_FALLBACK_RE.test(x) && !/match|in_kind/i.test(x)) ?? ks.find((_, i) => cols[i]?.type === 'currency');
    if (!k) continue;
    for (const row of Array.isArray(t.rows) ? t.rows : []) {
      const cell = rec(row)?.[k];
      const val = num(rec(cell) ? (rec(cell)!.raw ?? rec(cell)!.value) : cell);
      if (val !== null) {
        total += val;
        hasVal = true;
      }
    }
  }
  return hasVal ? total : null;
}

/** Deterministically evaluate draft completeness, RFP limits, budget, deadline, rubric, and approval. */
export function evaluateGrantComplianceReview(
  input: GrantComplianceReviewInput,
): GrantComplianceReviewResult {
  const blockers: GrantComplianceBlocker[] = [];
  // prettier-ignore
  const add = (code: GrantComplianceBlockerCode, targetId: string, detail: string) => blockers.push({ code, targetId, detail });
  const rfp = parseRfp(input);
  const secs = input.sections ?? [];
  const qa = Object.entries(input.questionAnswers ?? {});
  const usedQa = new Set<string>();
  const usedSec = new Set<number>();
  const units: Unit[] = [];
  // prettier-ignore
  const findQa = (id: string, t: string) => qa.find(([k]) => k === id || key(k) === key(t) || key(k) === key(id));
  // prettier-ignore
  const ctxW = (ctx: string | null | undefined) => num(ctx ? /\[?word\s+limit:\s*(\d[\d,]*)\]?/i.exec(ctx)?.[1] : null);
  // prettier-ignore
  const resolveTxt = (sec: ComplianceSectionInput | null, id: string, title: string) => {
    const hit = findQa(id, title);
    if (hit) usedQa.add(hit[0]);
    return (sec?.draftContent ?? '').trim() || (hit ? qaTxt(hit[1]) : '');
  };

  for (const req of rfp.reqSections) {
    // prettier-ignore
    const idx = secs.findIndex((s, i) => !usedSec.has(i) && (s.id === req.id || key(s.title) === key(req.title) || (s.questionText ? key(s.questionText) === key(req.title) : false)));
    const sec = idx >= 0 ? secs[idx] : null;
    if (idx >= 0) usedSec.add(idx);
    const text = resolveTxt(sec, req.id, req.title);
    if (!text) {
      if (req.req) add('missing_required_section', req.id, `Missing section: ${req.title}.`);
      continue;
    }
    // prettier-ignore
    units.push({ id: sec?.id ?? req.id, label: sec?.title ?? req.title, text, w: req.w ?? sec?.wordLimit ?? ctxW(sec?.sourceContext), c: req.c ?? sec?.charLimit, p: req.p ?? sec?.pageLimit, s: sec });
  }
  secs.forEach((s, i) => {
    if (usedSec.has(i)) return;
    const text = resolveTxt(s, s.id, s.title);
    // prettier-ignore
    if (text) units.push({ id: s.id, label: s.title, text, w: s.wordLimit ?? ctxW(s.sourceContext), c: s.charLimit, p: s.pageLimit, s });
  });
  for (const [k, v] of qa) {
    const t = usedQa.has(k) ? '' : qaTxt(v);
    if (t) units.push({ id: k, label: k, text: t });
  }
  for (const u of units) {
    const words = countWords(u.text);
    const checks: [number, number | null | undefined, GrantComplianceBlockerCode, string][] = [
      [words, u.w, 'over_word_limit', 'word limit'],
      [u.text.trim().length, u.c, 'over_char_limit', 'char limit'],
      [Math.ceil(words / 250), u.p, 'over_page_limit', 'page limit'],
    ];
    // prettier-ignore
    for (const [v, cap, code, lbl] of checks) if (cap && v > cap) add(code, u.id, `${u.label} exceeds ${lbl} (${v}/${cap}).`);
    const missing = extractMissingFactPlaceholders(u.text);
    // prettier-ignore
    if (missing.length > 0) add('unresolved_missing_fact', u.id, `${u.label} has unresolved facts: ${missing.join(', ')}.`);
  }
  const doneDocs = completedDocs(input.documentChecklist);
  // prettier-ignore
  for (const doc of rfp.reqDocs) if (!doneDocs.has(key(doc))) add('missing_required_attachment', doc, `Missing attachment: ${doc}.`);
  const dl = rfp.deadline ? Date.parse(rfp.deadline) : NaN;
  const now = input.nowIso ? Date.parse(input.nowIso) : Date.now();
  // prettier-ignore
  if (Number.isFinite(dl) && Number.isFinite(now) && dl < now) add('deadline_expired', 'deadline', `Deadline passed: ${rfp.deadline}.`);

  const reqAmt = num(input.amountRequested);
  const tblSum = sumBudget(input.budgetTables);
  const amt = reqAmt ?? tblSum;
  // prettier-ignore
  const addB = (d: string) => add('budget_amount_violation', 'budget', d);
  // prettier-ignore
  if (amt !== null && ((rfp.min !== null && amt < rfp.min) || (rfp.max !== null && amt > rfp.max))) addB(`Amount $${amt} is outside award range.`);
  // prettier-ignore
  if (reqAmt !== null && tblSum !== null && Math.abs(tblSum - reqAmt) > 1) addB(`Budget table $${tblSum} disagrees with requested $${reqAmt}.`);
  // prettier-ignore
  const claims = units.flatMap((u) => [...u.text.matchAll(REQ_RE)].map((m) => num(m[1] ?? m[2])).filter((n): n is number => n !== null));
  // prettier-ignore
  const bad = claims.find((c) => (reqAmt !== null && Math.abs(c - reqAmt) > 1) || (tblSum !== null && Math.abs(c - tblSum) > 1) || (amt === null && ((rfp.min !== null && c < rfp.min) || (rfp.max !== null && c > rfp.max))));
  // prettier-ignore
  if (bad !== undefined) addB(`Narrative claim $${bad} disagrees with budget or award range.`);

  // prettier-ignore
  const rubricGrade = rfp.criteria.length > 0 || units.length > 0 ? gradeApplicationAgainstRubric({ scoringCriteria: rfp.criteria, sections: units.map((u) => ({ sectionId: u.id, content: u.text, scoringCriteria: rfp.criteria, wordLimit: u.w, charLimit: u.c, citations: u.s?.citations, inlineCitationsStripped: u.s?.inlineCitationsStripped })) }) : null;
  const approvedByUser = str(input.approvedByUser);
  const approvedAt = str(input.approvedAt);
  // prettier-ignore
  return { compliant: blockers.length === 0, blockers, rubricGrade, approvalStatus: { approved: Boolean(approvedByUser && approvedAt), approvedByUser, approvedAt }, checkedSections: units.length };
}
