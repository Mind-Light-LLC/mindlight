/**
 * Headless Funder Progress Report synthesizer, dual artifact writer, and governed
 * Board distribution stager for `ReportsBuilderWorkbench`. Zero chat drawer required.
 */
import {
  assistantActions,
  orgArtifactsApi,
  orgAssertionsApi,
  programsApi,
  type OrgAssertionRow,
} from '@api';
import { fetchPhilChatNdjsonStream } from '@api/domains/intelligence/philChatNdjsonStream';
import type { ProgramsPageData, ProgramsPageProgram } from '../../data/programsPageData';
import { compactUsd } from './fundingFace';
import { PROGRAMS_TEAL_HEX } from './programsPortalDraft';
import type { AwardedGrant, OutcomeHighlightItem } from './reportsFace';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const FY_KEY_RE = /^financial_statement_fy(\d{4})$/i;
const KIND_LABELS: Record<string, string> = {
  form_990: 'IRS Form 990',
  board_budget: 'Board-Approved Budget',
};

export type AwardedGrantWithContact = AwardedGrant & {
  funderEmail?: string | null;
  contactEmail?: string | null;
};

interface HeadlessFunderReportInput {
  data: ProgramsPageData;
  selectedAward: AwardedGrantWithContact | null;
  selectedProgram: ProgramsPageProgram | null;
  checkedHighlights: readonly OutcomeHighlightItem[];
  recipientEmail?: string | null;
  timeoutMs?: number;
}

export type HeadlessFunderReportResult = Awaited<ReturnType<typeof generateHeadlessFunderReport>>;

const stripDashes = (text: string): string => text.replace(/[\u2014\u2013]/g, ' - ').trim();
const readNum = (v: unknown): number | null => {
  const n = v === null || v === undefined || v === '' ? NaN : Number(v);
  return Number.isFinite(n) ? n : null;
};
const sec = (id: string, heading: string, bodyMarkdown: string) => ({ id, heading, bodyMarkdown });

function hashReportText(text: string): string {
  const s = text.replace(/\s+/g, ' ').trim();
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i += 1) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return (h >>> 0).toString(16).padStart(8, '0');
}

export function resolveAwardRecipientEmail(
  explicitEmail?: string | null,
  award?: AwardedGrantWithContact | null,
): string | null {
  for (const raw of [explicitEmail, award?.funderEmail, award?.contactEmail, award?.funder]) {
    const trimmed = typeof raw === 'string' ? raw.trim() : '';
    if (EMAIL_RE.test(trimmed)) return trimmed;
  }
  return null;
}

export function summarizeFinancialAssertions(rows: readonly OrgAssertionRow[]): {
  lines: string[];
  citations: string[];
} {
  const lines: string[] = [];
  const citations: string[] = [];
  for (const row of rows) {
    if (!row || row.valid_to !== null || row.superseded_by !== null) continue;
    const fyMatch = FY_KEY_RE.exec(row.field_key ?? '');
    if (row.entity_domain !== 'financials' && !fyMatch) continue;
    const st =
      row.value_structured && typeof row.value_structured === 'object'
        ? row.value_structured
        : null;
    if (fyMatch || st) {
      const fy = readNum(st?.fiscal_year) ?? (fyMatch ? Number(fyMatch[1]) : null);
      const kind = KIND_LABELS[String(st?.source_kind ?? '')] ?? 'Audited Financials';
      const pairs: Array<[number | null, string]> = [
        [readNum(st?.total_revenue) ?? (fyMatch ? readNum(row.value_scalar) : null), 'revenue'],
        [readNum(st?.total_expenses), 'total expenses'],
        [readNum(st?.program_expenses), 'program expenses'],
        [readNum(st?.cash_and_equivalents), 'cash'],
      ];
      const parts = pairs.flatMap(([n, lbl]) => (n !== null ? [`${compactUsd(n)} ${lbl}`] : []));
      if (parts.length > 0) {
        const line = `${fy ? `FY${fy} ${kind}` : kind}: ${parts.join(', ')}`;
        lines.push(line);
        citations.push(`Org financial assertion (${row.field_key}): ${line}`);
        continue;
      }
    }
    if (typeof row.value_scalar === 'string' && row.value_scalar.trim()) {
      const val = stripDashes(row.value_scalar);
      lines.push(`${row.field_key.replace(/_/g, ' ')}: ${val}`);
      citations.push(`Org financial assertion (${row.field_key}): ${val}`);
    }
  }
  return { lines, citations };
}

export async function generateHeadlessFunderReport(input: HeadlessFunderReportInput) {
  const { data, selectedAward, selectedProgram, checkedHighlights } = input;
  const timeoutMs = input.timeoutMs ?? 6_000;
  const awardTitle = selectedAward?.title ?? 'Institutional Grant Award';
  const funderName = selectedAward?.funder ?? 'Grant Program Officer';
  const awardAmt =
    selectedAward?.awardedAmount !== null && selectedAward?.awardedAmount !== undefined
      ? compactUsd(selectedAward.awardedAmount)
      : 'Award on record';
  const progName = selectedProgram?.name ?? 'Organization Programs';
  const recipientEmail = resolveAwardRecipientEmail(input.recipientEmail, selectedAward);
  const enrolled = selectedProgram
    ? (data.activeEnrollment?.byProgram[selectedProgram.id] ??
      selectedProgram.beneficiaries_served ??
      null)
    : (data.activeEnrollment?.total ?? null);
  const fin = selectedProgram ? data.financials[selectedProgram.id] : undefined;
  const budgetText = typeof fin?.budget === 'number' ? compactUsd(fin.budget) : 'Not recorded';
  const spendText = typeof fin?.spend === 'number' ? compactUsd(fin.spend) : 'Not recorded';
  const coverageText =
    typeof fin?.coverage === 'number' ? `${fin.coverage}% grant covered` : 'Coverage pending';
  const servedText = data.peopleServed
    ? `${data.peopleServed.active_people.toLocaleString('en-US')} people across ${data.peopleServed.service_events.toLocaleString('en-US')} service events (last 30 days)`
    : '30-day service count not recorded';
  const hasOrg = data.nonprofitId.trim().length > 0;

  const assertionRows =
    hasOrg && typeof orgAssertionsApi?.listOrgRecordFacts === 'function'
      ? await orgAssertionsApi
          .listOrgRecordFacts(data.nonprofitId)
          .then((r) => (!r?.error && Array.isArray(r?.data) ? r.data : []))
          .catch(() => [] as OrgAssertionRow[])
      : [];
  const snapshots = summarizeFinancialAssertions(assertionRows);
  const citations = [
    `Award record: ${awardTitle} (${funderName}, ${awardAmt})`,
    `Program financial standing (${progName}): budget ${budgetText}, 90-day spend ${spendText}, ${coverageText}`,
    ...(enrolled !== null
      ? [`Active enrollment (${progName}): ${enrolled.toLocaleString('en-US')} participants`]
      : []),
    `Service delivery: ${servedText}`,
    ...checkedHighlights.map((h) => `${h.source}: ${h.label}`),
    ...snapshots.citations,
  ];
  let summary = `Dear ${funderName},\n\nThank you for your partnership through ${awardTitle} (${awardAmt}). ${progName} is actively delivering verified services (${servedText}) with ${budgetText} budgeted and ${spendText} in trailing 90-day spend.`;
  const prompt = `Write a concise, factual Executive Summary for a funder progress report to ${funderName} on "${awardTitle}" (${awardAmt}) supporting "${progName}". Cite verified figures: budget ${budgetText}, 90-day spend ${spendText}, service count (${servedText}), highlights (${checkedHighlights.map((h) => h.label).join('; ') || 'active tracking'}), and audited snapshots (${snapshots.lines.join('; ') || 'none recorded'}). Do not use em dashes or invent figures.`;

  let usedFallback = true;
  if (hasOrg) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const req = {
        nonprofitId: data.nonprofitId,
        prompt,
        pageContext: 'programs',
        ...(selectedProgram ? { programId: selectedProgram.id } : {}),
      };
      const env = await fetchPhilChatNdjsonStream(req, {
        abortSignal: ctrl.signal,
        chunkIdleTimeoutMs: timeoutMs,
      });
      const msg =
        env?.message && typeof env.message === 'object'
          ? (env.message as Record<string, unknown>)
          : null;
      const rawText = typeof msg?.text === 'string' ? stripDashes(msg.text) : '';
      if (
        env?.status === 'completed' &&
        env?.abstained !== true &&
        msg?.abstained !== true &&
        rawText
      ) {
        summary = rawText;
        usedFallback = false;
        for (const item of Array.isArray(msg?.citations) ? msg.citations : []) {
          const rec = item && typeof item === 'object' ? (item as Record<string, unknown>) : null;
          const v = typeof item === 'string' ? item : (rec?.label ?? rec?.title ?? rec?.snippet);
          if (typeof v === 'string' && v.trim() && !citations.includes(stripDashes(v))) {
            citations.push(stripDashes(v));
          }
        }
      }
    } catch {
      /* offline or timed out */
    } finally {
      clearTimeout(timer);
    }
  }

  const standing = [
    `- Grant Award: ${awardTitle} (${funderName}) · ${awardAmt}`,
    `- Program Budget & Spend (${progName}): ${budgetText} budget · ${spendText} 90-day spend · ${coverageText}`,
    ...(snapshots.lines.length > 0
      ? snapshots.lines.map((l) => `- Audited Financial Snapshot: ${l}`)
      : ['- Audited Financial Snapshot: No separate FY financial statement assertion recorded.']),
  ].join('\n');
  const outcomes = (
    checkedHighlights.length > 0
      ? checkedHighlights.map((h) => `- ${h.label} (${h.source})`)
      : [`- ${servedText}`]
  ).join('\n');
  const sections = [
    sec('executive-summary', 'Executive Summary', summary),
    sec('award-financial-standing', 'Award & Financial Standing', standing),
    sec('verified-program-outcomes', 'Verified Program Outcomes', outcomes),
    sec('provenance-citations', 'Provenance Citations', citations.map((c) => `- ${c}`).join('\n')),
  ];

  const title = `Progress Report: ${awardTitle} (${progName})`;
  const subject = `Funder Progress Report: ${progName} (${awardTitle})`;
  const fullMarkdown = sections.map((s) => `## ${s.heading}\n${s.bodyMarkdown}`).join('\n\n');
  const h = hashReportText(fullMarkdown);
  const marks = citations.map((ref) => ({ type: 'citation', attrs: { ref, h } }));
  const portalDraft = {
    id: `funder-progress-report-${selectedAward?.id ?? 'general'}-${selectedProgram?.id ?? 'org'}`,
    kind: 'stewardship_note',
    artifactKind: 'funder-report',
    accentHex: PROGRAMS_TEAL_HEX,
    title,
    donorName: funderName,
    donorEmail: recipientEmail,
    subject,
    citations,
    sealedBodyHash: h,
  };
  const doc: Record<string, unknown> = {
    type: 'doc',
    attrs: { sections, portalDraft },
    content: sections.map((s) => ({
      type: 'paragraph',
      content: [{ type: 'text', text: `## ${s.heading}\n${s.bodyMarkdown}`, marks }],
    })),
  };

  const pData = {
    artifact_type: 'grant_report',
    title,
    visibility: 'funder',
    content: { sections },
  };
  const [progRes, orgRes] = await Promise.all([
    selectedProgram && hasOrg && typeof programsApi?.createArtifact === 'function'
      ? Promise.resolve(
          programsApi.createArtifact(data.nonprofitId, selectedProgram.id, pData),
        ).catch(() => null)
      : Promise.resolve(null),
    hasOrg && typeof orgArtifactsApi?.create === 'function'
      ? orgArtifactsApi
          .create({ nonprofitId: data.nonprofitId, kind: 'funder-report', title, doc })
          .catch(() => null)
      : Promise.resolve(null),
  ]);

  const progRec = (progRes as { data?: { id?: unknown }; error?: unknown } | null) ?? null;
  const programOk = Boolean(progRes && !progRec?.error);
  const orgOk = Boolean(orgRes && !orgRes.error && orgRes.data);
  const saved = programOk || orgOk;

  let staged = false;
  let workItemId: string | null = null;
  if (saved && recipientEmail && hasOrg && typeof assistantActions?.execute === 'function') {
    const messages = [{ to: recipientEmail, name: funderName, subject, body: fullMarkdown }];
    const sp = {
      title: subject,
      audienceLabel: `${funderName} (${awardTitle})`,
      subject,
      messages,
    };
    const stageRes = await assistantActions
      .execute('mailer-send', sp, data.nonprofitId, { assistantKey: 'mailer' })
      .catch(() => null);
    staged = Boolean(stageRes?.success);
    const rawId = (stageRes?.data as { id?: unknown } | null)?.id;
    if (typeof rawId === 'string' && rawId.trim()) workItemId = rawId.trim();
  }

  const progId =
    saved && programOk && typeof progRec?.data?.id === 'string' ? progRec.data.id : null;
  const errText = 'Could not save funder progress report. Check your connection and try again.';
  return {
    saved,
    title,
    subject,
    funderName,
    recipientEmail,
    sections,
    fullMarkdown,
    citations,
    usedFallback,
    programArtifactId: progId,
    orgArtifactId: saved && orgOk && orgRes?.data ? orgRes.data.id : null,
    version: saved && orgOk && orgRes?.data ? orgRes.data.version : 1,
    stagedDistribution: staged,
    workItemId,
    errorMessage: saved ? null : errText,
  };
}
