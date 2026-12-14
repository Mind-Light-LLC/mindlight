import { shortTextHash } from './extractDocumentFacts.ts';
import {
  ORG_FACT_DOMAINS,
  type CitedOrgFact,
  type CompileOrgFactBaseInput,
  type OrgFactBaseSnapshot,
  type OrgFactDomain,
  type StagedFieldFactRow,
} from './types.ts';

const DOMAIN_META: Record<OrgFactDomain, readonly [string, string]> = {
  mission: ['Mission', 'Add mission statement or confirm extracted details.'],
  programs: ['Programs', 'Add at least one active program description.'],
  outcomes: ['Outcomes', 'Record a measurable program outcome metric.'],
  budget: ['Budget', 'Enter operating budget or confirm financial figures.'],
  staff: ['Staff', 'Add active staff or executive leadership details.'],
  past_grants: ['Past Grants', 'Log a past grant award or confirm funder history.'],
  board: ['Board', 'Add board member names/roles or confirm 990 Part VII officers.'],
};

const usd = (n: number): string => `$${n.toLocaleString('en-US')}`;
const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const num = (v: unknown): number | null => (typeof v === 'number' ? v : null);
const isConf = (f: CitedOrgFact): boolean =>
  f.verificationLevel === 'confirmed' && f.reviewStatus === 'confirmed';
const isBoard = (job?: string | null, role?: string | null, op?: string | null): boolean =>
  /\b(board|trustee|governor)\b/i.test(`${job ?? ''} ${role ?? ''} ${op ?? ''}`) &&
  !/\b(executive\s+director|ceo|staff|program\s+director)\b/i.test(`${job ?? ''} ${role ?? ''}`);

function fieldDomain(k: string, st?: Record<string, unknown> | null): OrgFactDomain | null {
  const raw = str(st?.domain) ?? '';
  if ((ORG_FACT_DOMAINS as ReadonlyArray<string>).includes(raw)) return raw as OrgFactDomain;
  const hit = ORG_FACT_DOMAINS.find((d) => k.startsWith(`org_fact.${d}.`) || k.startsWith(`${d}.`));
  return hit ?? null;
}

type Buckets = Record<OrgFactDomain, CitedOrgFact[]>;

function addOnboardingFacts(input: CompileOrgFactBaseInput, b: Buckets): void {
  const np = input.nonprofit;
  const add = (dom: OrgFactDomain, id: string, raw: string, title: string, is990 = false) =>
    b[dom].push({
      id,
      domain: dom,
      statement: raw.replace(/\s+/g, ' ').trim(),
      sourceKind: 'onboarding_record',
      sourceId: np.id,
      sourceTitle: title,
      providedOrInferred: 'provided',
      verificationLevel: 'confirmed',
      reviewStatus: 'confirmed',
      isNonGaap990: is990,
      taxYear: is990 ? (np.fiscal_year ?? null) : null,
      confidence: 1,
    });
  const m = input.mission;
  const mRaw = m?.mission_statement ?? np.mission_statement;
  if (mRaw?.trim()) add('mission', 'mission_primary', mRaw, 'Onboarding Mission');
  const vis = m?.vision_statement?.trim();
  if (vis) add('mission', 'mission_vis', `Vision: ${vis}`, 'Onboarding Mission');
  const toc = m?.theory_of_change?.trim();
  if (toc) add('mission', 'mission_toc', `Theory of change: ${toc}`, 'Onboarding Mission');
  for (const [i, p] of (input.programs ?? []).entries()) {
    if (!p.name.trim()) continue;
    const desc = (p.description ?? p.public_blurb ?? '').trim();
    const srv = p.beneficiaries_served ? ` (serves ${p.beneficiaries_served})` : '';
    const txt = `${p.name.trim()}${desc ? `: ${desc}` : ''}${srv}`;
    add('programs', p.id ?? `prog_${i}`, txt, 'Programs Record');
  }
  for (const [i, o] of (input.outcomes ?? []).entries()) {
    if (!o.metric_name.trim()) continue;
    const a = o.metric_achieved != null ? `achieved ${o.metric_achieved}` : '';
    const t = o.metric_target != null ? `target ${o.metric_target}` : '';
    const stat = a && t ? `${a}, ${t}` : a || t;
    const u = o.metric_unit ? ` ${o.metric_unit}` : '';
    const msg = `${o.metric_name}${stat ? `: ${stat}${u}` : ''}`;
    add('outcomes', o.id ?? `out_${i}`, msg, 'Outcomes');
  }
  const ab = input.grantProfile?.annual_budget;
  if ((ab ?? 0) > 0) add('budget', 'budget_prof', `Annual budget ${usd(Number(ab))}`, 'Profile');
  if (np.annual_revenue != null || np.annual_expenses != null) {
    const is990 = Boolean(np.tax_form_990_url || np.compliance_990_url || np.ein);
    const rev = np.annual_revenue != null ? `revenue ${usd(np.annual_revenue)}` : '';
    const exp = np.annual_expenses != null ? `expenses ${usd(np.annual_expenses)}` : '';
    const nums = rev && exp ? `${rev}, ${exp}` : rev || exp;
    const fy = np.fiscal_year ? `, FY ${np.fiscal_year}` : '';
    const tag = is990 ? ` (IRS Form 990, non-GAAP tax-filing basis${fy}, lagging)` : '';
    const ttl = is990 ? 'IRS Form 990' : 'Financial Profile';
    add('budget', 'budget_990', `${nums}${tag}`, ttl, is990);
  }
  for (const [i, tm] of (input.team ?? []).entries()) {
    if (tm.status && tm.status !== 'active') continue;
    const role = (tm.job_title ?? tm.role ?? tm.operator_role ?? 'Member').trim();
    const dom: OrgFactDomain = isBoard(tm.job_title, tm.role, tm.operator_role) ? 'board' : 'staff';
    const lbl = `${tm.full_name?.trim() || 'Unnamed'}: ${role}`;
    if (tm.full_name?.trim() || role) add(dom, tm.id ?? `tm_${i}`, lbl, 'Team Roster');
  }
  const staffN = input.grantProfile?.staff_count ?? np.team_size;
  if (!b.staff.length && (np.executive_director_name?.trim() || (staffN ?? 0) > 0)) {
    const ed = np.executive_director_name?.trim() ? `ED: ${np.executive_director_name.trim()}` : '';
    const sc = staffN ? `Staff count: ${staffN}` : '';
    add('staff', 'staff_prof', ed && sc ? `${ed}; ${sc}` : ed || sc, 'Organization Profile');
  }
  for (const [i, g] of (input.awardedGrants ?? []).entries()) {
    const isOk = /^(awarded|funded|completed|active)$/i.test(g.status ?? '');
    if (!isOk && !(Number(g.amount_awarded ?? 0) > 0)) continue;
    const f = str(g.creation_context?.funder_name) ?? (g.notes?.trim() || 'Awarded Grant');
    const a = g.amount_awarded != null ? usd(Number(g.amount_awarded)) : 'amount unrecorded';
    const dt = g.decision_date ? ` (${g.decision_date.slice(0, 10)})` : '';
    add('past_grants', g.id ?? `gr_${i}`, `${f}: ${a}${dt}`, 'Grant History');
  }
}

export function compileOrgFactBase(input: CompileOrgFactBaseInput): OrgFactBaseSnapshot {
  const buckets = {} as Buckets;
  for (const d of ORG_FACT_DOMAINS) buckets[d] = [];
  addOnboardingFacts(input, buckets);
  for (const [idx, ff] of (input.fieldFacts ?? []).entries()) {
    if (ff.deleted_at || ff.valid_to || ff.superseded_by) continue;
    const dom = fieldDomain(ff.field_key, ff.value_structured);
    const val = (ff.value ?? '').trim();
    const p = ff.provenance ?? {};
    const rev = String(p.review_status ?? ff.value_structured?.review_status ?? '');
    if (!dom || !val || rev === 'rejected') continue;
    const pOk = ff.provided_or_inferred === 'provided' && rev !== 'needs_confirmation';
    const ok = rev === 'confirmed' || pOk;
    buckets[dom].push({
      id: ff.id ?? `ff_${idx}`,
      domain: dom,
      statement: val,
      sourceKind: 'field_fact',
      sourceId: str(p.source_id) ?? ff.field_key,
      sourceTitle: str(p.source_title) ?? ff.field_key,
      section: str(p.section),
      page: num(p.page),
      evidenceQuote: str(p.quote),
      providedOrInferred: ok ? 'provided' : 'inferred',
      verificationLevel: ok ? 'confirmed' : 'unverified',
      reviewStatus: ok ? 'confirmed' : 'needs_confirmation',
      isNonGaap990: Boolean(p.is_non_gaap_990),
      taxYear: num(p.tax_year),
      confidence: typeof ff.confidence === 'number' ? ff.confidence : undefined,
      fieldKey: ff.field_key,
    });
  }
  for (const ef of input.extractedFacts ?? [])
    if (ef.reviewStatus !== 'rejected') buckets[ef.domain].push(ef);
  const presentDomains: OrgFactDomain[] = [];
  const missingDomains: OrgFactDomain[] = [];
  const unconfirmedDomains: OrgFactDomain[] = [];
  const prompts: Partial<Record<OrgFactDomain, string>> = {};
  const domainCounts = {} as OrgFactBaseSnapshot['domainCounts'];
  for (const d of ORG_FACT_DOMAINS) {
    const seen = new Set<string>();
    const dedup: CitedOrgFact[] = [];
    for (const f of buckets[d].sort((a, b) => Number(isConf(b)) - Number(isConf(a)))) {
      const k = f.statement.toLowerCase();
      if (!seen.has(k) && seen.add(k)) dedup.push(f);
    }
    buckets[d] = dedup;
    const conf = dedup.filter(isConf);
    const unconf = dedup.filter((f) => !isConf(f));
    domainCounts[d] = { confirmed: conf.length, unconfirmed: unconf.length, total: dedup.length };
    if (conf.length) presentDomains.push(d);
    else {
      missingDomains.push(d);
      const [lbl, prompt] = DOMAIN_META[d];
      if (unconf.length) unconfirmedDomains.push(d);
      const ask = `Confirm ${unconf.length} staged ${lbl.toLowerCase()} fact(s) or ${prompt.toLowerCase()}`;
      prompts[d] = unconf.length ? ask : prompt;
    }
  }
  return {
    nonprofitId: input.nonprofit.id,
    nonprofitName: (input.nonprofit.name ?? '').trim() || 'Organization',
    compiledAt: input.asOfIso ?? new Date().toISOString(),
    factsByDomain: buckets,
    confirmedFacts: ORG_FACT_DOMAINS.flatMap((d) => buckets[d].filter(isConf)),
    unconfirmedFacts: ORG_FACT_DOMAINS.flatMap((d) => buckets[d].filter((f) => !isConf(f))),
    readiness: {
      isMinimumComplete: !missingDomains.length,
      presentDomains,
      missingDomains,
      unconfirmedDomains,
      promptsForMissingDomains: prompts,
    },
    domainCounts,
  };
}

export function buildOrgFactBaseDoc(snapshot: OrgFactBaseSnapshot) {
  const r = snapshot.readiness;
  const doms = r.presentDomains.join(', ') || 'none';
  const lines = [
    `# ${snapshot.nonprofitName}: Organization Fact Base`,
    '',
    `Confirmed domains: ${r.presentDomains.length}/7 (${doms})`,
  ];
  const ud = r.unconfirmedDomains.join(', ');
  if (ud) lines.push(`Unconfirmed draft domains: ${ud}`);
  for (const d of ORG_FACT_DOMAINS) {
    if (!snapshot.factsByDomain[d].length) continue;
    lines.push('', `## ${DOMAIN_META[d][0]}`);
    for (const f of snapshot.factsByDomain[d]) {
      const yr = f.taxYear ? ` TY ${f.taxYear}` : '';
      const f990 = f.isNonGaap990 ? `Form 990 non-GAAP/lagging${yr}` : '';
      const pg = f.page != null ? `p. ${f.page}` : '';
      const unc = f.verificationLevel !== 'confirmed' ? 'Needs confirmation' : '';
      const tags = [`Source: ${f.sourceTitle}`, f.section, pg, f990, unc].filter(Boolean);
      lines.push(`- ${f.statement} [${tags.join('; ')}]`);
    }
  }
  if (r.missingDomains.length) {
    lines.push('', '## Missing Confirmed Domains (Omitted Above When Absent)');
    for (const d of r.missingDomains)
      lines.push(`- ${d}: ${r.promptsForMissingDomains[d] ?? DOMAIN_META[d][1]}`);
  }
  return { title: 'Organization Fact Base', markdown: lines.join('\n') };
}

export function toStagedFieldFactRows(params: {
  nonprofitId: string;
  tenantId?: string | null;
  facts: ReadonlyArray<CitedOrgFact>;
}): StagedFieldFactRow[] {
  const tenant = (params.tenantId ?? '').trim() || params.nonprofitId;
  return params.facts.map((f, idx) => {
    const clean = f.statement.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    const slug = clean.replace(/^_+|_+$/g, '').slice(0, 28) || 'fact';
    const meta = {
      quote: f.evidenceQuote ?? null,
      page: f.page ?? null,
      section: f.section ?? null,
      review_status: 'needs_confirmation',
      verification_status: 'unverified',
      is_non_gaap_990: Boolean(f.isNonGaap990),
      tax_year: f.taxYear ?? null,
    };
    const key = `org_fact.${f.domain}.${slug}_${shortTextHash(`${f.domain}:${f.statement}`)}_${idx}`;
    const conf = typeof f.confidence === 'number' ? Math.max(0, Math.min(1, f.confidence)) : 0.65;
    return {
      nonprofit_id: params.nonprofitId,
      field_key: key,
      value: f.statement,
      value_structured: { ...meta, domain: f.domain, statement: f.statement },
      provenance: {
        ...meta,
        source_id: f.sourceId,
        source_title: f.sourceTitle,
        source_kind: f.sourceKind,
        tenant_id: tenant,
      },
      verification_level: 'L0',
      provided_or_inferred: 'inferred',
      confidence: conf,
      source_system: 'onboarding_doc_extract',
      source_record_id: f.sourceId,
    };
  });
}
