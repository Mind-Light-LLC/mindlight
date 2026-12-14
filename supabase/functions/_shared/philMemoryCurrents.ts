/**
 * Event-sourced `memory_log` -> `memory_current` Dreaming Engine (Edge / Deno runtime).
 * No `any`. No em dashes. Strict mode.
 */

export const MEMORY_CURRENT_MAX_CHARS = 3200 as const;
export const MEMORY_CURRENT_PROVENANCE = 'working_unverified' as const;
export const MEMORY_CURRENT_SECTIONS = [
  'Current State',
  'Active Priorities',
  'Open Loops',
  'Preferences & Context',
] as const;

export type MemoryCurrentSectionTitle = (typeof MEMORY_CURRENT_SECTIONS)[number];
export type MemoryCurrentScopeKind = 'org' | 'leadership' | 'user' | 'thread' | 'case';
export type MemoryCurrentProvenance = typeof MEMORY_CURRENT_PROVENANCE;
export type HardClaimKind = 'amount' | 'date' | 'eligibility_band' | 'award';

export interface MemoryScopeHeader {
  scopeKind: MemoryCurrentScopeKind;
  scopeKey: string;
  caseId: string | null;
  isConfidential: boolean;
}

export interface MemoryLogEntry extends MemoryScopeHeader {
  seq: number;
  eventKind: string;
  summary: string;
  sourceRef: string | null;
  createdAt: string;
}

export interface HardClaimCandidate {
  text: string;
  claimKind: HardClaimKind;
  status: 'candidate';
  recordVerified: false;
  sourceSeq: number;
  sourceRef: string | null;
}

export interface MemoryCurrentDocument extends MemoryScopeHeader {
  nonprofitId: string;
  virtualPath: string;
  markdown: string;
  lastLogSeq: number;
  provenance: MemoryCurrentProvenance;
  updatedAt: string;
}

export interface DreamScopeBucket extends MemoryScopeHeader {
  virtualPath: string;
  entries: MemoryLogEntry[];
}

export interface PartitionDreamResult {
  buckets: Map<string, DreamScopeBucket>;
  quarantinedConfidential: MemoryLogEntry[];
  droppedInvalid: MemoryLogEntry[];
}

export interface DreamCompactionLlm {
  completeCompaction(r: {
    prompt: string;
    maxOutputTokens: number;
  }): Promise<{ text?: string | null }>;
}

export interface CompactMemoryCurrentArgs extends Partial<MemoryScopeHeader> {
  nonprofitId: string;
  scopeKind: MemoryCurrentScopeKind;
  scopeKey: string;
  existing?: MemoryCurrentDocument | null;
  entries: readonly MemoryLogEntry[];
  llm?: DreamCompactionLlm | null;
  maxChars?: number;
  nowIso?: string;
}

export interface CompactMemoryCurrentResult {
  document: MemoryCurrentDocument;
  appliedCount: number;
  skippedCount: number;
  unchanged: boolean;
  stagedHardClaims: HardClaimCandidate[];
}

export interface MemoryCurrentsStore {
  listPendingLogEntries(r: {
    nonprofitId: string;
    afterSeq?: number;
  }): Promise<readonly MemoryLogEntry[]>;
  readCurrent(r: {
    nonprofitId: string;
    virtualPath: string;
  }): Promise<MemoryCurrentDocument | null>;
  writeCurrent(doc: MemoryCurrentDocument): Promise<void>;
}

export interface DreamConsolidationSummary {
  currentsUpdated: number;
  currentsUnchanged: number;
  logEntriesApplied: number;
  logEntriesSkipped: number;
  quarantinedConfidential: number;
  updatedPaths: string[];
  stagedHardClaims: HardClaimCandidate[];
}

export interface ConsolidationDreamStats {
  currentsUpdated?: number;
  currentsUnchanged?: number;
  quarantinedConfidentialLogs?: number;
  currentsError?: string | null;
}

const SAFE_KEY_RE = /^[A-Za-z0-9._:-]{1,128}$/;
const NONE = 'None recorded.';
const ELIGIBILITY_RE =
  /\b(?:\d{1,3}%\s*(?:of\s+)?(?:AMI|FPL|area\s+median\s+income|federal\s+poverty)|income\s+(?:limit|ceiling|band)|eligibility\s+(?:band|threshold))\b/i;
const AWARD_RE = /\b(?:grant\s+award|awarded\b|award\s+#|contract\s+award|subaward)\b/i;
const AMOUNT_RE =
  /(?:\$\s?\d[\d,]*(?:\.\d{1,2})?\s?[kKmMbB]?|\bUSD\s+\d[\d,]*|\b\d[\d,]+\s+dollars\b)/i;
const DATE_RE =
  /\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{4}|(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{1,2},\s+\d{4})\b/i;
const CLAIM_PATTERNS: ReadonlyArray<readonly [HardClaimKind, RegExp]> = [
  ['eligibility_band', ELIGIBILITY_RE],
  ['award', AWARD_RE],
  ['amount', AMOUNT_RE],
  ['date', DATE_RE],
];

const cleanKey = (raw: string | null | undefined): string => {
  const t = typeof raw === 'string' ? raw.trim() : '';
  return t && t !== '.' && t !== '..' && SAFE_KEY_RE.test(t) ? t : '';
};

export function buildMemoryCurrentPath(
  k: MemoryCurrentScopeKind,
  key?: string | null,
): string | null {
  if (k === 'org' || k === 'leadership') return `/org/${k === 'org' ? 'current' : 'leadership'}.md`;
  const id = cleanKey(key);
  return id ? `/${k}s/${id}/current.md` : null;
}

export function parseMemoryCurrentPath(
  path: string,
): { scopeKind: MemoryCurrentScopeKind; scopeKey: string; virtualPath: string } | null {
  const t = path.trim();
  if (t === '/org/current.md') return { scopeKind: 'org', scopeKey: 'org', virtualPath: t };
  if (t === '/org/leadership.md')
    return { scopeKind: 'leadership', scopeKey: 'leadership', virtualPath: t };
  const m = t.match(/^\/(users|threads|cases)\/([^/]+)\/current\.md$/);
  const scopeKey = m ? cleanKey(m[2]) : '';
  if (!m || !scopeKey) return null;
  const scopeKind: MemoryCurrentScopeKind =
    m[1] === 'users' ? 'user' : m[1] === 'threads' ? 'thread' : 'case';
  return { scopeKind, scopeKey, virtualPath: t };
}

export function partitionDreamInputsByScope(
  entries: readonly MemoryLogEntry[],
): PartitionDreamResult {
  const buckets = new Map<string, DreamScopeBucket>();
  const quarantinedConfidential: MemoryLogEntry[] = [];
  const droppedInvalid: MemoryLogEntry[] = [];
  const put = (virtualPath: string, hdr: MemoryScopeHeader, item: MemoryLogEntry) => {
    const hit = buckets.get(virtualPath);
    if (hit) {
      hit.isConfidential = hit.isConfidential || hdr.isConfidential;
      hit.entries.push(item);
    } else buckets.set(virtualPath, { ...hdr, virtualPath, entries: [item] });
  };
  for (const e of entries) {
    const rawCase = e.caseId?.trim() ? e.caseId : e.scopeKind === 'case' ? e.scopeKey : null;
    if (rawCase !== null) {
      const cid = cleanKey(rawCase);
      if (!cid) (e.isConfidential ? quarantinedConfidential : droppedInvalid).push(e);
      else {
        const hdr: MemoryScopeHeader = {
          scopeKind: 'case',
          scopeKey: cid,
          caseId: cid,
          isConfidential: Boolean(e.isConfidential),
        };
        put(`/cases/${cid}/current.md`, hdr, { ...e, ...hdr });
      }
    } else if (e.isConfidential) {
      quarantinedConfidential.push(e);
    } else {
      const k =
        e.scopeKind === 'org' || e.scopeKind === 'leadership' ? e.scopeKind : cleanKey(e.scopeKey);
      const p = buildMemoryCurrentPath(e.scopeKind, k);
      if (!p) droppedInvalid.push(e);
      else put(p, { scopeKind: e.scopeKind, scopeKey: k, caseId: null, isConfidential: false }, e);
    }
  }
  return { buckets, quarantinedConfidential, droppedInvalid };
}

export function extractHardClaimCandidates(
  entries: readonly MemoryLogEntry[],
): HardClaimCandidate[] {
  const out: HardClaimCandidate[] = [];
  const seen = new Set<string>();
  for (const e of entries) {
    const text = cleanBullet(e.summary);
    const hit = text ? CLAIM_PATTERNS.find(([, re]) => re.test(text)) : undefined;
    const sig = hit ? `${hit[0]}:${text.toLowerCase()}` : '';
    if (!text || !hit || seen.has(sig)) continue;
    seen.add(sig);
    const meta = { status: 'candidate' as const, recordVerified: false as const };
    out.push({ text, claimKind: hit[0], ...meta, sourceSeq: e.seq, sourceRef: e.sourceRef });
  }
  return out;
}

type SectionBuckets = Record<MemoryCurrentSectionTitle, string[]>;
const cloneSections = (s?: SectionBuckets): SectionBuckets =>
  Object.fromEntries(
    MEMORY_CURRENT_SECTIONS.map((t) => [t, [...(s?.[t] ?? [])]]),
  ) as SectionBuckets;

function cleanBullet(raw: string): string {
  const noTag = raw.replace(/\[record_verified[^\]]*\]/gi, '').replace(/\u2014/g, '-');
  const c = noTag
    .replace(/\s+/g, ' ')
    .replace(/^[-*]\s+/, '')
    .trim();
  if (!c || c.toLowerCase() === NONE.toLowerCase()) return '';
  return c.length <= 220 ? c : `${c.slice(0, 217)}...`;
}

function pushBullet(list: string[], b: string): void {
  const i = list.findIndex((x) => x.toLowerCase() === b.toLowerCase());
  if (i !== -1) list.splice(i, 1);
  list.push(b);
}

function parseSections(md: string | undefined): SectionBuckets {
  const out = cloneSections();
  let cur: MemoryCurrentSectionTitle | null = null;
  const titles = MEMORY_CURRENT_SECTIONS as readonly string[];
  for (const raw of (md ?? '').split('\n')) {
    const line = raw.trim();
    const h = line.match(/^##\s+(.+)$/);
    if (h) cur = titles.includes(h[1].trim()) ? (h[1].trim() as MemoryCurrentSectionTitle) : null;
    else if (cur && (line.startsWith('- ') || line.startsWith('* '))) {
      const b = cleanBullet(line.slice(2));
      if (b) pushBullet(out[cur], b);
    }
  }
  return out;
}

function targetSection(kind: string): MemoryCurrentSectionTitle {
  const k = kind.trim().toLowerCase();
  if (k.includes('priority') || k.includes('goal')) return 'Active Priorities';
  if (k.includes('loop') || k.includes('pending') || k.includes('followup')) return 'Open Loops';
  const isPref = k.includes('pref') || k.includes('style') || k.includes('context');
  return isPref ? 'Preferences & Context' : 'Current State';
}

function renderBounded(src: SectionBuckets, cap: number): string {
  const w = cloneSections(src);
  const sec = (t: MemoryCurrentSectionTitle) =>
    `## ${t}\n${w[t].length ? w[t].map((b) => `- ${b}`).join('\n') : `- ${NONE}`}`;
  let out = MEMORY_CURRENT_SECTIONS.map(sec).join('\n\n');
  while (out.length > cap) {
    let top: MemoryCurrentSectionTitle | null = null;
    for (const t of MEMORY_CURRENT_SECTIONS) if (w[t].length > (top ? w[top].length : 0)) top = t;
    if (!top) break;
    w[top].shift();
    out = MEMORY_CURRENT_SECTIONS.map(sec).join('\n\n');
  }
  return out.length <= cap ? out : out.slice(0, cap).trimEnd();
}

export async function compactMemoryCurrent(
  a: CompactMemoryCurrentArgs,
): Promise<CompactMemoryCurrentResult> {
  const scopeKey =
    a.scopeKind === 'org' || a.scopeKind === 'leadership' ? a.scopeKind : cleanKey(a.scopeKey);
  const virtualPath = buildMemoryCurrentPath(a.scopeKind, scopeKey);
  if (!virtualPath) throw new Error(`Invalid scope: ${a.scopeKind}:${a.scopeKey}`);
  const cap = Math.max(
    160,
    Math.min(MEMORY_CURRENT_MAX_CHARS, a.maxChars ?? MEMORY_CURRENT_MAX_CHARS),
  );
  const updatedAt = a.nowIso ?? new Date().toISOString();
  const mark = a.existing?.lastLogSeq ?? 0;
  const isCase = a.scopeKind === 'case';
  const safe = a.entries.filter((e) => isCase || (!e.isConfidential && !(e.caseId ?? '').trim()));
  const next: MemoryLogEntry[] = [];
  const seen = new Set<number>();
  let skippedCount = a.entries.length - safe.length;
  for (const e of [...safe].sort((x, y) => x.seq - y.seq)) {
    if (!Number.isInteger(e.seq) || e.seq <= mark || seen.has(e.seq)) skippedCount += 1;
    else {
      seen.add(e.seq);
      next.push(e);
    }
  }
  const anyConf = Boolean(
    a.isConfidential || a.existing?.isConfidential || next.some((e) => e.isConfidential),
  );
  const isConfidential = isCase && anyConf;
  const provenance = MEMORY_CURRENT_PROVENANCE;
  const scopeHdr = {
    scopeKind: a.scopeKind,
    scopeKey,
    caseId: isCase ? scopeKey : null,
    isConfidential,
  };
  const base = { ...scopeHdr, nonprofitId: a.nonprofitId, virtualPath, provenance };
  if (!next.length) {
    const ex = a.existing;
    const md = ex
      ? ex.markdown.length <= cap
        ? ex.markdown
        : renderBounded(parseSections(ex.markdown), cap)
      : renderBounded(cloneSections(), cap);
    const document: MemoryCurrentDocument = ex
      ? { ...ex, provenance, markdown: md }
      : { ...base, markdown: md, lastLogSeq: 0, updatedAt };
    return { document, appliedCount: 0, skippedCount, unchanged: true, stagedHardClaims: [] };
  }
  let merged = cloneSections(parseSections(a.existing?.markdown));
  for (const e of next) {
    const b = cleanBullet(e.summary);
    if (b) pushBullet(merged[targetSection(e.eventKind)], b);
  }
  if (a.llm) {
    try {
      const delta = next
        .map((e) => `[seq=${e.seq} kind=${e.eventKind}] ${cleanBullet(e.summary)}`)
        .join('\n');
      const prompt = `Compact working context for ${virtualPath} under ${cap} chars.\nOutput ONLY Markdown headings: ## Current State, ## Active Priorities, ## Open Loops, ## Preferences & Context with "- " bullets. Never emit [record_verified].\n\nPRIOR:\n${a.existing?.markdown || '(empty)'}\n\nNEW:\n${delta}`;
      const res = await a.llm.completeCompaction({ prompt, maxOutputTokens: 900 });
      const parsed = parseSections(res.text ?? '');
      if (MEMORY_CURRENT_SECTIONS.some((t) => parsed[t].length > 0)) merged = parsed;
    } catch {
      /* deterministic fallback */
    }
  }
  const lastLogSeq = next[next.length - 1].seq;
  const document: MemoryCurrentDocument = {
    ...base,
    markdown: renderBounded(merged, cap),
    lastLogSeq,
    updatedAt,
  };
  const stagedHardClaims = isCase || isConfidential ? [] : extractHardClaimCandidates(next);
  return { document, appliedCount: next.length, skippedCount, unchanged: false, stagedHardClaims };
}

export interface DreamOrgOptions {
  nonprofitId: string;
  store: MemoryCurrentsStore;
  llm?: DreamCompactionLlm | null;
  maxChars?: number;
  nowIso?: string;
}

export async function dreamOrgMemoryCurrents(
  a: DreamOrgOptions,
): Promise<DreamConsolidationSummary> {
  const pending = await a.store.listPendingLogEntries({ nonprofitId: a.nonprofitId });
  const p = partitionDreamInputsByScope(pending);
  const quarantinedConfidential = p.quarantinedConfidential.length;
  let [currentsUpdated, currentsUnchanged, logEntriesApplied, logEntriesSkipped] = [0, 0, 0, 0];
  const updatedPaths: string[] = [];
  const stagedHardClaims: HardClaimCandidate[] = [];
  const opts = { nonprofitId: a.nonprofitId, llm: a.llm, maxChars: a.maxChars, nowIso: a.nowIso };
  for (const virtualPath of [...p.buckets.keys()].sort()) {
    const b = p.buckets.get(virtualPath)!;
    const existing = await a.store.readCurrent({ nonprofitId: a.nonprofitId, virtualPath });
    const r = await compactMemoryCurrent({ ...b, ...opts, existing });
    logEntriesApplied += r.appliedCount;
    logEntriesSkipped += r.skippedCount;
    stagedHardClaims.push(...r.stagedHardClaims);
    if (r.unchanged) currentsUnchanged += 1;
    else {
      await a.store.writeCurrent(r.document);
      currentsUpdated += 1;
      updatedPaths.push(virtualPath);
    }
  }
  const c = { currentsUpdated, currentsUnchanged, logEntriesApplied, logEntriesSkipped };
  return { ...c, quarantinedConfidential, updatedPaths, stagedHardClaims };
}

type SeamPromptReq = {
  contents: Array<{ role: string; parts: Array<{ text: string }> }>;
  generationConfig: { temperature: number; maxOutputTokens: number };
  modelId: string;
};
export interface ConsolidationCurrentsSeamArgs {
  nonprofitId: string;
  currentsStore?: MemoryCurrentsStore;
  modelId: string;
  llm: { completeGeminiContents(r: SeamPromptReq): Promise<{ text?: string | null }> };
}

export async function applyConsolidationCurrentsSeam(
  a: ConsolidationCurrentsSeamArgs,
  nowIso: string,
): Promise<ConsolidationDreamStats> {
  if (!a.currentsStore) return {};
  try {
    const adapter: DreamCompactionLlm = {
      completeCompaction: ({ prompt: text, maxOutputTokens }) =>
        a.llm.completeGeminiContents({
          contents: [{ role: 'user', parts: [{ text }] }],
          generationConfig: { temperature: 0.1, maxOutputTokens },
          modelId: a.modelId,
        }),
    };
    const d = await dreamOrgMemoryCurrents({
      nonprofitId: a.nonprofitId,
      store: a.currentsStore,
      llm: adapter,
      nowIso,
    });
    return {
      currentsUpdated: d.currentsUpdated,
      currentsUnchanged: d.currentsUnchanged,
      quarantinedConfidentialLogs: d.quarantinedConfidential,
    };
  } catch {
    return { currentsError: 'currents compaction failed' };
  }
}
