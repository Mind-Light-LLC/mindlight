export type RfpAmbiguityCode =
  | 'missing_deadline'
  | 'missing_award_range'
  | 'unstated_geography'
  | 'conflicting_limits'
  | 'partial_extract_coverage'
  | 'grants_gov_synopsis_only'
  | 'unverified_quote';
export type RfpAmbiguityFlag = { code: RfpAmbiguityCode; message: string; field?: string };
export interface RfpIntakeMeta {
  sourceType: 'text' | 'pdf_upload' | 'url' | 'grants_gov';
  fileName?: string | null;
  sourceUrl?: string | null;
  grantsGovId?: string | null;
  synopsisOnly?: boolean;
  extractCoverage?: { complete?: boolean; chunksFailed?: number } | null;
}
export type RfpVerifiedCitation = {
  page: number;
  lineStart: number;
  lineEnd: number;
  quote: string;
  locatorLabel: string;
};

type Rec = Record<string, unknown>;
type Cat = 'narrative' | 'financial' | 'personnel' | 'formatting' | 'data_table' | 'attachment';
const PAGE_RE =
  /^(?:[-=*\s]*)(?:\[)?page\s+(\d{1,4})(?:\s*(?:of|\/)\s*\d{1,4})?(?:\])?(?:[-=*\s]*)$/i;
const LOC_RE = /page\s+(\d{1,4})(?:,\s*lines?\s+(\d{1,6}))?/i;
const KEYS = 'narrative_sections,narrative,questions,financial,personnel,formatting'.split(',');
const YN: Record<string, boolean> = { true: true, yes: true, false: false, no: false };
const norm = (v: string) => v.replace(/\s+/g, ' ').trim();
const rec = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Rec) : null);
const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const strList = (v: unknown) => arr(v).map(str).filter(Boolean) as string[];
const pS = (r: Rec | null, ...ks: string[]) => ks.map((k) => str(r?.[k])).find(Boolean) ?? null;
const num = (v: unknown, s = String(v ?? '').replace(/[$,\s%]/g, '')) =>
  v != null && s !== '' && Number.isFinite(+s) ? +s : null;
const pN = (r: Rec | null, ...ks: string[]) =>
  ks.map((k) => num(r?.[k])).find((n) => n !== null) ?? null;
const yn = (v: unknown) => (typeof v === 'boolean' ? v : (YN[String(v).toLowerCase()] ?? null));
function pick<T>(xs: unknown, keys: string, fn: (label: string, r: Rec | null) => T): T[] {
  return arr(xs).flatMap((x) => {
    const r = rec(x);
    const label = pS(r, ...keys.split(',')) ?? str(x);
    return label ? [fn(label, r)] : [];
  });
}
function catOf(s: string): Cat {
  if (/budget|financ/i.test(s)) return 'financial';
  if (/staff|person|bio/i.test(s)) return 'personnel';
  if (/attach|doc/i.test(s)) return 'attachment';
  return /table|data/i.test(s) ? 'data_table' : /format/i.test(s) ? 'formatting' : 'narrative';
}

export function annotateRfpTextWithLocators(rawText: string) {
  const cleaned = rawText.replace(/\r\n?/g, '\n').replace(/^\f+|\f+$/g, '');
  const segs = cleaned.split('\f');
  const lines: Array<{ page: number; line: number; text: string; normalized: string }> = [];
  const out: string[] = [];
  let page = 1;
  let lineNum = 0;
  for (let s = 0; s < segs.length; s++) {
    if (s > 0) page = Math.max(page + 1, s + 1);
    const raw = segs[s].split('\n');
    if (s < segs.length - 1 && raw.length > 1 && !raw[raw.length - 1]) raw.pop();
    for (const l of raw) {
      const pm = PAGE_RE.exec(l.trim());
      if (pm && +pm[1] >= 1 && +pm[1] <= 5000) page = +pm[1];
      const text = l.trimEnd();
      lines.push({ page, line: ++lineNum, text, normalized: norm(text) });
      out.push(text ? `[Page ${page}] [Line ${lineNum}] ${text}` : '');
    }
  }
  const pageCount = lines.reduce((m, l) => Math.max(m, l.page), 1);
  return { annotatedText: out.join('\n'), pageCount, lineCount: lineNum, lines };
}
export type RfpTextIndex = ReturnType<typeof annotateRfpTextWithLocators>;

export function verifyRfpQuoteLocator(
  index: RfpTextIndex,
  candidateQuote: string | null | undefined,
  fallbackLocator?: string | { page?: number; line?: number } | null,
): RfpVerifiedCitation | null {
  if (typeof candidateQuote !== 'string') return null;
  const target = norm(candidateQuote.replace(/^(?:\[Page\s+\d+\]\s*)?(?:\[Line\s+\d+\]\s*)?/i, ''));
  if (target.length < 4) return null;
  const ne = index.lines.filter((l) => l.normalized.length > 0);
  const hits: RfpVerifiedCitation[] = [];
  for (let i = 0; i < ne.length; i++) {
    let joined = '';
    for (let j = i; j < Math.min(ne.length, i + 8); j++) {
      joined = joined ? `${joined} ${ne[j].normalized}` : ne[j].normalized;
      const pos = joined.indexOf(target);
      if (pos === -1) continue;
      if (j > i && pos > ne[i].normalized.length) break;
      const { page, line: lineStart } = ne[i];
      const lineEnd = ne[j].line;
      const locatorLabel = `[Page ${page}, ${lineStart === lineEnd ? `Line ${lineStart}` : `Lines ${lineStart}-${lineEnd}`}]`;
      hits.push({ page, lineStart, lineEnd, quote: target, locatorLabel });
      break;
    }
  }
  if (hits.length <= 1) return hits[0] ?? null;
  const m = typeof fallbackLocator === 'string' ? LOC_RE.exec(fallbackLocator) : null;
  const fb = typeof fallbackLocator === 'object' ? fallbackLocator : null;
  const hp = m ? +m[1] : fb?.page;
  const hl = m?.[2] ? +m[2] : fb?.line;
  if (hp === undefined) return hits[0];
  const d = (c: RfpVerifiedCitation) =>
    Math.abs(c.page - hp) * 1000 + Math.abs(c.lineStart - (hl ?? c.lineStart));
  return hits.sort((a, b) => d(a) - d(b))[0];
}

export function buildParsedRfpRecord(
  extracted: Rec,
  rawText: string,
  meta: RfpIntakeMeta = { sourceType: 'text' },
) {
  const index = annotateRfpTextWithLocators(rawText);
  const ambiguityFlags: RfpAmbiguityFlag[] = [];
  const flag = (code: RfpAmbiguityCode, message: string, field?: string) => {
    if (!ambiguityFlags.some((f) => f.code === code && f.field === field))
      ambiguityFlags.push({ code, message, field });
  };
  const cite = (r: Rec | null, field: string, qk = 'quote', ck = 'citation') => {
    const q = pS(r, qk, 'source_context');
    const c = str(r?.[ck]);
    if (!q && !c) return null;
    const v = q ? verifyRfpQuoteLocator(index, q, c) : null;
    if (!v) flag('unverified_quote', `Unverified quote: ${field}`, field);
    return v;
  };
  const fin = rec(extracted.financials) ?? {};
  const amountMin = pN(fin, 'award_floor', 'min_award');
  const amountMax = pN(fin, 'award_ceiling', 'budget_limit');
  if (amountMin === null && amountMax === null)
    flag('missing_award_range', 'Missing.', 'awardRange');
  if (amountMin !== null && amountMax !== null && amountMin > amountMax)
    flag('conflicting_limits', 'Floor > ceiling.', 'awardRange');

  const tl = rec(extracted.timeline) ?? {};
  const submissionDeadline =
    pS(tl, 'submission_deadline', 'application_deadline') ?? str(extracted.deadline);
  const dlCite = cite({ ...extracted, ...tl }, 'deadline', 'deadline_quote', 'deadline_citation');
  if (!submissionDeadline) flag('missing_deadline', 'Missing deadline.', 'deadline');

  const geography = strList(extracted.geographic_focus).filter(
    (g) => !/^(unstated|unknown)$/i.test(g),
  );
  if (!geography.length) flag('unstated_geography', 'Geography unstated.', 'eligibility.geography');

  const tasks = rec(extracted.application_tasks) ?? {};
  const seenSig = new Map<string, string>();
  let secIdx = 0;
  const requiredSections = KEYS.flatMap((key) =>
    pick(tasks[key], 'section_name,title,task,question', (title, r) => {
      const prompt = pS(r, 'prompt', 'description', 'question') ?? title;
      const wordLimit = num(r?.word_limit);
      const charLimit = num(r?.char_limit);
      const pageLimit = num(r?.page_limit);
      const mW = /(\d[\d,]*)\s*words?\b/i.exec(prompt);
      if (wordLimit !== null && mW && wordLimit !== +mW[1].replace(/,/g, ''))
        flag('conflicting_limits', `Word conflict: ${title}`, title);
      const sig = `${wordLimit}|${charLimit}|${pageLimit}`;
      const prev = seenSig.get(title.toLowerCase());
      if (prev && prev !== sig) flag('conflicting_limits', `Duplicate: ${title}`, title);
      seenSig.set(title.toLowerCase(), sig);
      const s0 = title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      return {
        id: `sec-${++secIdx}-${s0.slice(0, 40) || 'sec'}`,
        title,
        prompt,
        category: catOf(pS(r, 'category', 'type') ?? key),
        wordLimit,
        charLimit,
        pageLimit,
        required: r?.required !== false,
        citation: cite(r, `section:${title}`),
      };
    }),
  );
  const scoringCriteria = pick(extracted.evaluation_criteria, 'criterion,name', (criterion, r) => ({
    criterion,
    weight: str(r?.weight),
    maxPoints: pN(r, 'max_points', 'points', 'weight'),
    description: str(r?.description) ?? '',
    citation: cite(r, `criterion:${criterion}`),
  }));
  const attachments = pick(extracted.required_documents, 'name,document_name,title', (name, r) => ({
    name,
    required: r?.required !== false,
    format: str(r?.format),
    notes: pS(r, 'notes', 'description'),
    citation: cite(r, `attachment:${name}`),
  }));
  const pa = rec(extracted.post_award) ?? {};
  const repList = arr(extracted.reporting_requirements).length
    ? extracted.reporting_requirements
    : (pa.reporting_requirements ?? pa.reporting_deadlines);
  const reportingDuties = pick(repList, 'report_type,report,title,type', (reportType, r) => ({
    reportType,
    frequencyOrDue:
      pS(r, 'frequency', 'cadence', 'due_date', 'due_rule') ?? str(pa.reporting_frequency),
    description: pS(r, 'description', 'due_rule') ?? reportType,
    citation: cite(r, `reporting:${reportType}`),
  }));
  const cov = meta.extractCoverage;
  if (cov && (!cov.complete || Number(cov.chunksFailed) > 0))
    flag('partial_extract_coverage', 'Partial coverage.', 'source');
  const synopsisOnly = Boolean(meta.synopsisOnly || meta.sourceType === 'grants_gov');
  if (synopsisOnly) flag('grants_gov_synopsis_only', 'Grants.gov synopsis only.', 'source');

  const { sourceType: type, fileName = null, sourceUrl: url = null, grantsGovId = null } = meta;
  const { pageCount, lineCount } = index;
  const source = { type, fileName, url, grantsGovId, synopsisOnly, pageCount, lineCount };
  const [timezone, loiDeadline] = [str(tl.deadline_timezone), str(tl.loi_deadline)];
  const deadline = { submissionDeadline, timezone, loiDeadline, citation: dlCite };
  const [totalPool, expectedAwards] = [num(fin.total_available), num(fin.expected_awards)];
  const awardRange = { amountMin, amountMax, totalPool, expectedAwards, currency: 'USD' as const };
  const eligibility = {
    applicantTypes: strList(extracted.eligible_applicants),
    geography,
    matchRequired: yn(fin.cost_sharing_required ?? fin.match_required),
    matchPercent: pN(fin, 'match_percent', 'cost_sharing_percentage'),
    auditRequired: yn(fin.audit_required ?? pa.audit_required),
    disqualifiers: strList(extracted.disqualifiers),
  };
  const budgetRules = {
    indirectCostCapPct: pN(fin, 'indirect_cost_cap_pct', 'indirect_cost_limit'),
    matchNotes: pS(fin, 'match_notes', 'cost_sharing_details'),
    allowableNotes: pS(fin, 'allowable_costs', 'budget_notes'),
    unallowableNotes: str(fin.unallowable_costs),
  };
  return {
    source,
    eligibility,
    deadline,
    awardRange,
    requiredSections,
    scoringCriteria,
    attachments,
    budgetRules,
    reportingDuties,
    ambiguityFlags,
  };
}
export type ParsedRfpRecord = ReturnType<typeof buildParsedRfpRecord>;
export type RfpRequiredSection = ParsedRfpRecord['requiredSections'][number];
