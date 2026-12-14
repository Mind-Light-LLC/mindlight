import { extractReturnTaxYear, parsePartViiOfficers } from '../irs990/partViiOfficers.ts';
import type {
  CitedOrgFact,
  ExtractDocInput,
  FactCandidateInput,
  OrgFactDomain,
  OrgFactSourceKind,
} from './types.ts';

interface PageSlice {
  page: number;
  text: string;
}

const MD_RE = /^#{1,4}\s+(.+?)\s*$/;
const CAPS_RE = /^(?:\d+[.)]?\s+)?[A-Z][A-Z0-9 &/,-]{3,55}$/;
const COLON_RE = /^(?:\d+(?:\.\d+)?[.)]?\s+)?([A-Za-z][A-Za-z0-9 &/,-]{2,55}):\s*(.*)$/;
const PAGE_RE = /^(?:---|===|\[)?\s*Page\s+(\d+)(?:\s+of\s+\d+)?\s*(?:---|===|\])?$/i;
const STAFF_RE = /executive\s+director|ceo|chief\b|cfo|coo|managing|program\s+director|staff/i;
const BOARD_RE = /\b(board|trustee|chair|secretary|treasurer)\b/i;

const RULES: ReadonlyArray<readonly [OrgFactDomain, RegExp, RegExp]> = [
  ['board', /board|trustee|governance/, /\bboard\s+(?:chair|member|trustee|of\s+directors)\b/],
  ['past_grants', /past\s+grant|grant\s+hist/, /\b(?:awarded|grant\s+from|foundation\s+grant)\b/],
  ['outcomes', /outcome|impact|metric|evaluat/, /\b(?:\d+%|achieved|target\s+of|outcomes?)\b/],
  ['budget', /budget|financial|fiscal|990/, /\b(?:operating\s+budget|total\s+(?:rev|exp)|\$\d)\b/],
  ['staff', /staff|leadership|personnel|team/, /\b(?:executive\s+director|ceo|fte|staff)\b/],
  ['programs', /program|service|initiative/, /\b(?:serves\s+\d+|workshop|clinic|cohort)\b/],
  [
    'mission',
    /mission|vision|purpose|theory\s+of\s+change/,
    /\b(?:our\s+mission|mission|vision)\b/,
  ],
];

const norm = (s: string): string => s.replace(/\s+/g, ' ').trim().toLowerCase();
const usd = (n: number): string => `$${n.toLocaleString('en-US')}`;

export function shortTextHash(raw: string): string {
  let hash = 2166136261;
  for (let i = 0; i < raw.length; i += 1) hash = Math.imul(hash ^ raw.charCodeAt(i), 16777619);
  return (hash >>> 0).toString(16);
}

function splitPages(rawText: string): PageSlice[] {
  if (!rawText.trim()) return [];
  if (rawText.includes('\f')) {
    return rawText
      .split('\f')
      .map((t, i) => ({ page: i + 1, text: t }))
      .filter((p) => p.text.trim());
  }
  const pages: PageSlice[] = [];
  let page = 1;
  let buf: string[] = [];
  for (const line of rawText.split(/\r?\n/)) {
    const m = PAGE_RE.exec(line.trim());
    if (!m) {
      buf.push(line);
      continue;
    }
    if (buf.join('\n').trim()) pages.push({ page, text: buf.join('\n') });
    page = Number(m[1]) || page + 1;
    buf = [];
  }
  if (buf.join('\n').trim()) pages.push({ page, text: buf.join('\n') });
  return pages.length ? pages : [{ page: 1, text: rawText }];
}

export function verifyExtractedFactsAgainstSource(
  candidates: ReadonlyArray<FactCandidateInput>,
  rawText: string,
  defaults?: {
    sourceKind?: OrgFactSourceKind;
    sourceId?: string;
    sourceTitle?: string;
    taxYear?: number | null;
  },
): CitedOrgFact[] {
  const normSource = norm(rawText);
  if (!normSource) return [];
  const pages = splitPages(rawText);
  const seen = new Set<string>();
  const out: CitedOrgFact[] = [];
  for (let i = 0; i < candidates.length; i += 1) {
    const c = candidates[i];
    const quote = (c.evidenceQuote ?? '').trim();
    const stmt = c.statement.replace(/\s+/g, ' ').trim();
    const nq = norm(quote);
    if (quote.length < 5 || !stmt || !normSource.includes(nq)) continue;
    const key = `${c.domain}::${stmt.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const srcId = c.sourceId ?? defaults?.sourceId ?? 'uploaded-doc';
    const page = c.page ?? pages.find((p) => norm(p.text).includes(nq))?.page ?? 1;
    const conf = typeof c.confidence === 'number' ? Math.max(0, Math.min(1, c.confidence)) : 0.7;
    out.push({
      id: c.id ?? `fact_${c.domain}_${shortTextHash(`${c.domain}:${srcId}:${stmt}`)}_${i}`,
      domain: c.domain,
      statement: stmt,
      sourceKind: c.sourceKind ?? defaults?.sourceKind ?? 'past_proposal',
      sourceId: srcId,
      sourceTitle: c.sourceTitle ?? defaults?.sourceTitle ?? 'Uploaded document',
      section: c.section ?? null,
      page,
      evidenceQuote: quote,
      providedOrInferred: 'inferred',
      verificationLevel: 'unverified',
      reviewStatus: 'needs_confirmation',
      isNonGaap990: Boolean(c.isNonGaap990),
      taxYear: c.taxYear ?? defaults?.taxYear ?? null,
      confidence: conf,
    });
  }
  return out;
}

function xmlTag(xml: string, tags: ReadonlyArray<string>): string | null {
  for (const tag of tags) {
    const m = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, 'i').exec(xml);
    if (m?.[1].trim()) return m[1].trim();
  }
  return null;
}

function officerQuote(xml: string, name: string, title: string): string {
  const idx = xml.toLowerCase().indexOf(name.toLowerCase());
  if (idx < 0) return name;
  const start = Math.max(0, xml.lastIndexOf('<', idx));
  const tIdx = xml.toLowerCase().indexOf(title.toLowerCase(), idx);
  const end =
    tIdx >= 0 ? xml.indexOf('>', tIdx + title.length) : xml.indexOf('>', idx + name.length);
  const slice = xml.slice(start, end > start ? Math.min(end + 1, start + 260) : idx + name.length);
  return slice.trim() || name;
}

function extractForm990Xml(xml: string, taxYear: number | null): FactCandidateInput[] {
  const out: FactCandidateInput[] = [];
  const note = `IRS Form 990 (non-GAAP tax-filing basis${taxYear ? `, TY ${taxYear}` : ''}, lagging record)`;
  const push = (d: OrgFactDomain, st: string, sec: string, eq: string) =>
    out.push({
      domain: d,
      statement: st,
      section: sec,
      page: 1,
      evidenceQuote: eq,
      isNonGaap990: true,
      taxYear,
    });
  const mission = xmlTag(xml, ['MissionDesc', 'ActivityOrMissionDesc']);
  if (mission && mission.length >= 10)
    push('mission', `Form 990 mission: ${mission} (${note})`, 'Part I Mission', mission);
  for (const m of xml.matchAll(/<ProgSrvcAccomGrp\b[^>]*>([\s\S]*?)<\/ProgSrvcAccomGrp>/gi)) {
    const desc = xmlTag(m[1], ['Desc']);
    if (!desc) continue;
    const exp = xmlTag(m[1], ['ExpenseAmt']);
    const expTxt = exp ? ` [reported expense ${usd(Number(exp))}]` : '';
    push('programs', `Form 990 Part III: ${desc}${expTxt} (${note})`, 'Part III Programs', desc);
  }
  const revRe =
    /<(CYTotalRevenueAmt|TotalRevenueCurrentYeaAmt|TotalRevenueAmt)\b[^>]*>([^<]+)<\/\1>/i;
  const expRe =
    /<(CYTotalExpensesAmt|TotalExpensesCurrentYeaAmt)\b[^>]*>([^<]+)<\/\1>|<TotalFunctionalExpensesGrp\b[^>]*>[\s\S]*?<TotalAmt\b[^>]*>([^<]+)<\/TotalAmt>/i;
  for (const [re, lbl, sec] of [
    [revRe, 'revenue', 'Part I Revenue'],
    [expRe, 'expenses', 'Part I Expenses'],
  ] as const) {
    const m = re.exec(xml);
    const amt = Number((m?.[2] ?? m?.[3] ?? m?.[1] ?? '').replace(/[^0-9.-]/g, ''));
    if (m && Number.isFinite(amt))
      push('budget', `Form 990 total ${lbl} ${usd(amt)} (${note})`, sec, m[0]);
  }
  for (const o of parsePartViiOfficers(xml)) {
    const isStaff =
      STAFF_RE.test(o.title) || ((o.compensation ?? 0) > 0 && !BOARD_RE.test(o.title));
    const comp = o.compensation ? `, comp ${usd(o.compensation)}` : '';
    const quote = officerQuote(xml, o.name, o.title);
    push(
      isStaff ? 'staff' : 'board',
      `${o.name}, ${o.title}${comp} (${note})`,
      'Part VII Officers',
      quote,
    );
  }
  return out;
}

function extractTextCandidates(
  content: string,
  is990: boolean,
  taxYear: number | null,
): FactCandidateInput[] {
  const out: FactCandidateInput[] = [];
  const tag = is990 ? ` (IRS Form 990, non-GAAP, lagging${taxYear ? ` TY ${taxYear}` : ''})` : '';
  for (const slice of splitPages(content)) {
    let section = 'Document Body';
    for (const rawLine of slice.text.split(/\r?\n/)) {
      const line = rawLine.trim().replace(/^[-*•]\s+/, '');
      if (line.length < 8) continue;
      const md = MD_RE.exec(rawLine.trim());
      if (md) {
        section = md[1];
        continue;
      }
      if (CAPS_RE.test(line)) {
        section = line;
        continue;
      }
      const colon = COLON_RE.exec(line);
      let sec = section;
      if (colon) {
        if (!colon[2].trim()) {
          section = colon[1].trim();
          continue;
        }
        sec = `${section} ${colon[1].trim()}`;
      }
      const dom = RULES.find(
        ([, sRe, tRe]) => sRe.test(sec.toLowerCase()) || tRe.test(line.toLowerCase()),
      )?.[0];
      if (!dom) continue;
      out.push({
        domain: dom,
        statement: `${line}${tag}`,
        section: sec,
        page: slice.page,
        evidenceQuote: line,
        isNonGaap990: is990,
        taxYear,
      });
    }
  }
  return out;
}

export function extractFactsFromUploadedDoc(input: ExtractDocInput): CitedOrgFact[] {
  const trimmed = input.content.trim();
  const xml = input.xmlContent?.trim() || (trimmed.startsWith('<') ? trimmed : '');
  const yrMatch = /\b(?:tax\s+year|ty|fy)\s*(20\d{2})\b/i.exec(input.content);
  const taxYear =
    input.taxYear ??
    (xml ? extractReturnTaxYear(xml) : null) ??
    (yrMatch ? Number(yrMatch[1]) : null);
  const is990 = input.kind === 'form_990';
  const cands = [
    ...(is990 && xml ? extractForm990Xml(xml, taxYear) : []),
    ...(!trimmed.startsWith('<') ? extractTextCandidates(input.content, is990, taxYear) : []),
  ];
  const combined = [input.content, input.xmlContent ?? ''].filter(Boolean).join('\n');
  return verifyExtractedFactsAgainstSource(cands, combined, {
    sourceKind: input.kind,
    sourceId: input.sourceId,
    sourceTitle: input.title,
    taxYear,
  });
}
