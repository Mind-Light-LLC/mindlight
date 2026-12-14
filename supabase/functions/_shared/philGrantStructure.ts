import {
  type GrantStructurePackV1,
  type GrantStructureSectionEntryV1,
  GRANT_STRUCTURE_PACK_VERSION,
  buildExpectedSectionKeysFromApplicationTasks,
  normalizePackSectionsToExpectedKeys,
  wordCount,
} from './grantStructurePack.ts';
import { normalizePhilTokenUsage, type PhilTokenUsage } from './philTokenUsage.ts';
import { openRouterGenerateJson } from './openRouterGenerateJson.ts';

export type NonprofitBriefForGrantStructure = {
  name?: string | null;
  mission?: string | null;
  ein?: string | null;
  focus_areas?: string[] | null;
  year_founded?: number | null;
  staff_count?: number | null;
  annual_revenue?: number | null;
};

export type GenerateGrantStructurePackParams = {
  geminiKey: string;
  grant: Record<string, unknown>;
  nonprofit: NonprofitBriefForGrantStructure | null;
  linkedPrograms?: Array<{ name?: string; description?: string; goals?: string }>;
  knowledgeBaseExcerpt?: string | null;
  model?: string;
};

async function callGeminiJson(
  prompt: string,
  _geminiKey: string,
  model?: string,
): Promise<{ data: Record<string, unknown>; usage: PhilTokenUsage | null }> {
  const { text, raw } = await openRouterGenerateJson({
    systemInstruction: '',
    userText: prompt,
    modelId: model,
    temperature: 0.25,
    maxOutputTokens: 8192,
  });

  const rawUsage = raw && typeof raw === 'object' ? (raw as { usage?: unknown }).usage : undefined;
  const usage = normalizePhilTokenUsage(
    rawUsage && typeof rawUsage === 'object' ? (rawUsage as Record<string, unknown>) : null,
  );

  if (!text || typeof text !== 'string') return { data: {}, usage };

  const cleaned = text
    .replace(/```json\n?/g, '')
    .replace(/```\n?/g, '')
    .trim();
  try {
    return { data: JSON.parse(cleaned) as Record<string, unknown>, usage };
  } catch {
    console.warn('grant structure: JSON parse failed', cleaned.slice(0, 200));
    return { data: {}, usage };
  }
}

function parseSolicitation(grant: Record<string, unknown>): Record<string, unknown> {
  const sp = grant.solicitation_parsed;
  if (!sp) return {};
  if (typeof sp === 'string') {
    try {
      return JSON.parse(sp) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  if (typeof sp === 'object') return sp as Record<string, unknown>;
  return {};
}

function buildStructurePrompt(params: {
  grant: Record<string, unknown>;
  parsed: Record<string, unknown>;
  nonprofit: NonprofitBriefForGrantStructure | null;
  linkedPrograms: GenerateGrantStructurePackParams['linkedPrograms'];
  knowledgeBaseExcerpt: string | null;
  expectedKeys: string[];
}): string {
  const { grant, parsed, nonprofit, linkedPrograms, knowledgeBaseExcerpt, expectedKeys } = params;

  const applicationTasks = (parsed.application_tasks as Record<string, unknown>) || {};
  const keysJson = JSON.stringify(expectedKeys);

  return `You are an expert nonprofit grant writer. Produce a STARTER application structure (~60% complete): NOT submission-ready.
Honest framing: drafts are first-pass; flag gaps explicitly.

Return ONLY valid JSON matching this shape:
{
  "version": 1,
  "sections": {
    "<EXACT_KEY_FROM_LIST>": {
      "title": "short human title",
      "content": "draft body text for this section",
      "confidence": 0.0-1.0,
      "sources_used": ["brief note what you used"]
    }
  },
  "checklist": {
    "missing_inputs": ["bullets: org inputs still needed"],
    "attachment_gaps": ["bullets: required docs/attachments not yet evidenced"],
    "evaluation_alignment": ["bullets: how drafted sections map to criteria / what is still thin"]
  },
  "suggested_task_progress": { "<task-key>": true }
}

RULES:
1. Use EXACTLY these section object keys under "sections" (no other keys): ${keysJson}
2. Write substantive draft text for 2-4 highest-leverage sections only (typically need, program design, goals; executive summary can be shorter). For other keys, use a 1-2 sentence outline placeholder OR empty string content — still include the key with title.
3. Use only information from the grant + nonprofit context below; do not invent statistics or awards.
4. Checklist must reference evaluation criteria, required_documents, hidden_requirements, and eligibility when present.
5. suggested_task_progress: set true for task keys (same format as section keys, e.g. narrative-0) where you wrote substantive drafts.

GRANT (JSON excerpt):
${JSON.stringify(
  {
    id: grant.id,
    title: grant.title,
    funder_name: grant.funder_name,
    description:
      typeof grant.description === 'string' ? grant.description.slice(0, 4000) : grant.description,
    deadline: grant.deadline,
    requirements: grant.requirements,
    eligibility_checklist: grant.eligibility_checklist,
    required_documents: grant.required_documents,
    hidden_requirements: grant.hidden_requirements,
    solicitation_parsed: parsed,
  },
  null,
  2,
).slice(0, 24000)}

APPLICATION_TASKS (for alignment): ${JSON.stringify(applicationTasks).slice(0, 12000)}

NONPROFIT:
${JSON.stringify(nonprofit || {}, null, 2).slice(0, 6000)}

LINKED_PROGRAMS (samples):
${JSON.stringify(linkedPrograms || []).slice(0, 8000)}

ORG FILES / KNOWLEDGE (excerpt, may be empty):
${knowledgeBaseExcerpt ? knowledgeBaseExcerpt.slice(0, 4000) : '(none)'}
`;
}

export function formatGrantStructurePackForPhil(pack: GrantStructurePackV1): string {
  const lines: string[] = [
    '## Starter grant structure (~60%)',
    '',
    'This is a **starter / in-progress** pack — not submission-ready. Refine every section in the grant workspace.',
    '',
  ];

  const sectionEntries = Object.entries(pack.sections);
  if (sectionEntries.length > 0) {
    lines.push('### Draft sections');
    for (const [key, sec] of sectionEntries) {
      if (!sec?.content?.trim()) continue;
      lines.push(`**${sec.title || key}** (\`${key}\`)`);
      lines.push('');
      lines.push(sec.content.trim());
      lines.push('');
    }
  }

  const c = pack.checklist;
  if (c) {
    lines.push('### Missing inputs');
    for (const x of c.missing_inputs || []) lines.push(`- ${x}`);
    lines.push('');
    lines.push('### Attachment gaps');
    for (const x of c.attachment_gaps || []) lines.push(`- ${x}`);
    lines.push('');
    lines.push('### Evaluation alignment');
    for (const x of c.evaluation_alignment || []) lines.push(`- ${x}`);
  }

  return lines.join('\n');
}

export async function generateGrantStructurePack(
  params: GenerateGrantStructurePackParams,
): Promise<{ pack: GrantStructurePackV1; llmUsage: PhilTokenUsage | null }> {
  const { geminiKey, grant, nonprofit, linkedPrograms, knowledgeBaseExcerpt, model } = params;
  const parsed = parseSolicitation(grant);
  const applicationTasks = (parsed.application_tasks as Record<string, unknown>) || {};
  const expectedKeys = buildExpectedSectionKeysFromApplicationTasks(applicationTasks);

  const prompt = buildStructurePrompt({
    grant,
    parsed,
    nonprofit: nonprofit || null,
    linkedPrograms,
    knowledgeBaseExcerpt: knowledgeBaseExcerpt || null,
    expectedKeys,
  });

  const rawResult = await callGeminiJson(prompt, geminiKey, model);
  const raw = rawResult.data;

  const rawSections = raw.sections as Record<string, GrantStructureSectionEntryV1> | undefined;
  const sections = normalizePackSectionsToExpectedKeys(rawSections, expectedKeys);

  const rawCheck = raw.checklist as Record<string, unknown> | undefined;
  const checklist = {
    missing_inputs: Array.isArray(rawCheck?.missing_inputs)
      ? (rawCheck.missing_inputs as string[]).filter((s) => typeof s === 'string')
      : [],
    attachment_gaps: Array.isArray(rawCheck?.attachment_gaps)
      ? (rawCheck.attachment_gaps as string[]).filter((s) => typeof s === 'string')
      : [],
    evaluation_alignment: Array.isArray(rawCheck?.evaluation_alignment)
      ? (rawCheck.evaluation_alignment as string[]).filter((s) => typeof s === 'string')
      : [],
  };

  const rawProgress = raw.suggested_task_progress as Record<string, unknown> | undefined;
  const suggested_task_progress: Record<string, boolean> = {};
  if (rawProgress && typeof rawProgress === 'object') {
    for (const [k, v] of Object.entries(rawProgress)) {
      if (v === true) suggested_task_progress[k] = true;
    }
  }

  return {
    pack: {
      version: GRANT_STRUCTURE_PACK_VERSION,
      sections,
      checklist,
      suggested_task_progress:
        Object.keys(suggested_task_progress).length > 0 ? suggested_task_progress : undefined,
    },
    llmUsage: rawResult.usage,
  };
}

export function packToQuestionAnswers(
  pack: GrantStructurePackV1,
  nowIso: string,
): Record<string, { content: string; word_count: number; last_saved: string }> {
  const out: Record<string, { content: string; word_count: number; last_saved: string }> = {};
  for (const [key, sec] of Object.entries(pack.sections)) {
    const content = typeof sec?.content === 'string' ? sec.content : '';
    if (!content.trim()) continue;
    out[key] = {
      content,
      word_count: wordCount(content),
      last_saved: nowIso,
    };
  }
  return out;
}
