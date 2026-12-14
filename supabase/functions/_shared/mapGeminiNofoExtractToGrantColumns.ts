/** Trimmed string, or null when absent or blank. */
function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

/**
 * An ISO calendar date, or null. Deliberately strict: the post-award prompt is
 * told to leave `due_date` null and put relative timing in `due_rule`, so
 * anything that is not a real date here is a model slip ("annually", "90 days
 * after closeout") and must NOT become a deadline. Dropping it keeps the rule
 * text, which is honest, instead of a date nobody can stand behind.
 */
function isoDate(value: unknown): string | null {
  const raw = text(value);
  if (!raw) return null;
  if (!/^\d{4}-\d{2}-\d{2}([T ]|$)/.test(raw)) return null;
  return Number.isNaN(new Date(raw).getTime()) ? null : raw;
}

/** One normalized reporting obligation, or null when it carries no substance. */
function reportingEntry(entry: unknown): Record<string, unknown> | null {
  if (typeof entry === 'string') {
    const label = text(entry);
    return label
      ? { report: label, type: null, cadence: null, due_rule: null, due_date: null }
      : null;
  }
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null;
  const e = entry as Record<string, unknown>;
  const report = text(e.report) ?? text(e.name) ?? text(e.type);
  const dueRule = text(e.due_rule) ?? text(e.due);
  if (!report && !dueRule) return null;
  return {
    report: report ?? 'Report',
    type: text(e.type),
    cadence: text(e.cadence),
    due_rule: dueRule,
    due_date: isoDate(e.due_date),
    submitted_via: text(e.submitted_via),
    source_context: text(e.source_context),
  };
}

/**
 * Project the post_award object onto the three real `grant_opportunities`
 * columns. `post_award_reporting` is the one-line human summary; the two jsonb
 * columns carry the structured lists. Absent input writes nothing rather than
 * an empty array, so a parse that saw no reporting section does not overwrite a
 * better earlier one with `[]`.
 */
export function mapPostAwardColumns(postAward: Record<string, unknown>): Record<string, unknown> {
  const update: Record<string, unknown> = {};

  const deadlines = Array.isArray(postAward.reporting_deadlines)
    ? postAward.reporting_deadlines.map(reportingEntry).filter(Boolean)
    : [];
  if (deadlines.length > 0) update.reporting_deadlines = deadlines;

  const requirements = Array.isArray(postAward.requirements)
    ? (postAward.requirements as unknown[])
        .map((r) => {
          if (typeof r === 'string') {
            const label = text(r);
            return label ? { requirement: label, type: null, source_context: null } : null;
          }
          if (!r || typeof r !== 'object') return null;
          const row = r as Record<string, unknown>;
          const requirement = text(row.requirement);
          return requirement
            ? { requirement, type: text(row.type), source_context: text(row.source_context) }
            : null;
        })
        .filter(Boolean)
    : [];
  if (requirements.length > 0) update.post_award_requirements = requirements;

  // The human-readable summary line, built from whatever the parser had.
  const summaryParts = [
    text(postAward.reporting_frequency)
      ? `Reporting: ${text(postAward.reporting_frequency)}`
      : null,
    text(postAward.closeout_period) ? `Closeout: ${text(postAward.closeout_period)}` : null,
    deadlines.length > 0 ? `${deadlines.length} scheduled report(s)` : null,
  ].filter(Boolean);
  if (summaryParts.length > 0) update.post_award_reporting = summaryParts.join('. ');

  return update;
}

/**
 * Map Gemini NOFO_ENRICHMENT_PROMPT JSON payload → grant_opportunities column patch.
 * Mirrors enrichSingleGrant shaping so imported RFPs behave like orchestrated NOFOs.
 */

export function mapGeminiNofoExtractToGrantColumns(
  extracted: Record<string, unknown>,
): Record<string, unknown> {
  const update: Record<string, unknown> = {
    nofo_enriched_at: new Date().toISOString(),
    enrichment_status: 'complete',
    processing_state: 'ready',
    is_discoverable: false,
  };

  if (extracted.ai_grant_summary) {
    update.ai_grant_summary = extracted.ai_grant_summary;
    update.summary =
      typeof extracted.ai_grant_summary === 'string'
        ? (extracted.ai_grant_summary as string).slice(0, 800)
        : extracted.summary;
  }

  if (extracted.categories && Array.isArray(extracted.categories)) {
    update.categories = extracted.categories;
    update.focus_areas = extracted.categories as string[];
  }

  if (extracted.key_requirements && Array.isArray(extracted.key_requirements)) {
    update.key_requirements = (extracted.key_requirements as Record<string, unknown>[]).map(
      (r) => ({
        requirement: typeof r === 'string' ? r : String(r?.requirement ?? ''),
        source_context:
          typeof r === 'object' && r && r.source_context != null ? String(r.source_context) : null,
      }),
    );
  }

  if (extracted.required_documents && Array.isArray(extracted.required_documents)) {
    update.required_documents = (extracted.required_documents as Record<string, unknown>[]).map(
      (d) => ({
        document_name: typeof d === 'string' ? d : String(d?.document_name ?? d?.name ?? ''),
        description: typeof d === 'object' && d?.description != null ? String(d.description) : null,
        source_context:
          typeof d === 'object' && d?.source_context != null ? String(d.source_context) : null,
      }),
    );
  }

  if (extracted.nofo_parsed_questions && Array.isArray(extracted.nofo_parsed_questions)) {
    // Items arrive either as bare strings or as question objects; the union
    // type keeps the string branch (q.trim) type-checkable under strict.
    update.nofo_parsed_questions = (
      extracted.nofo_parsed_questions as (string | Record<string, unknown>)[]
    )
      .map((q, i) => {
        const text =
          typeof q === 'string'
            ? q.trim()
            : String(q?.text ?? q?.question ?? q?.prompt ?? '').trim();
        if (!text) return null;
        const section = typeof q === 'object' && q?.section != null ? String(q.section) : null;
        const requirements =
          typeof q === 'object' && q?.requirements != null ? String(q.requirements) : null;
        const id = typeof q === 'object' && q?.id != null ? String(q.id) : `nofo_meeting_${i}`;
        return { id, text, section, requirements, type: 'meeting_followup' };
      })
      .filter(Boolean);
  }

  const parsed: Record<string, unknown> = {};

  if (extracted.application_tasks && typeof extracted.application_tasks === 'object') {
    parsed.application_tasks = extracted.application_tasks;
  }
  if (extracted.financials && typeof extracted.financials === 'object') {
    parsed.financials = extracted.financials;
  }
  if (extracted.timeline && typeof extracted.timeline === 'object') {
    parsed.timeline = extracted.timeline;

    const tl = extracted.timeline as Record<string, unknown>;
    const deadline =
      typeof tl.application_deadline === 'string'
        ? tl.application_deadline
        : typeof tl.loi_deadline === 'string'
          ? tl.loi_deadline
          : undefined;
    if (deadline) update.deadline = deadline;
  }
  // Post-award reporting. `grant_opportunities` has carried post_award_reporting,
  // post_award_requirements and reporting_deadlines since the baseline, and until
  // now NOTHING wrote them: measured on prod, 6, 3 and 5 rows of 546. The blob
  // went into solicitation_parsed and stopped there, so the question "when does
  // this grant need a report" had no column to answer from. Fill both: the blob
  // keeps every downstream reader working, the columns make it queryable.
  if (extracted.post_award && typeof extracted.post_award === 'object') {
    parsed.post_award = extracted.post_award;
    Object.assign(update, mapPostAwardColumns(extracted.post_award as Record<string, unknown>));
  }

  if (extracted.evaluation_criteria && Array.isArray(extracted.evaluation_criteria)) {
    parsed.evaluation_criteria = (extracted.evaluation_criteria as Record<string, unknown>[]).map(
      (c) => {
        if (typeof c === 'string') {
          return { criterion: c, weight: '', description: '' };
        }
        const entry: Record<string, unknown> = {
          criterion: String(c?.criterion ?? c?.name ?? ''),
          weight: String(c?.weight ?? c?.points ?? ''),
          description: String(c?.description ?? ''),
        };
        if (typeof c?.max_points === 'number') entry.max_points = c.max_points;
        if (typeof c?.word_limit === 'number') entry.word_limit = c.word_limit;
        if (typeof c?.char_limit === 'number') entry.char_limit = c.char_limit;
        if (typeof c?.page_limit === 'number') entry.page_limit = c.page_limit;
        if (typeof c?.citation === 'string') entry.citation = c.citation;
        if (typeof c?.quote === 'string') entry.quote = c.quote;
        return entry;
      },
    );
  }

  if (extracted.eligibility_checklist && Array.isArray(extracted.eligibility_checklist)) {
    parsed.eligibility_checklist = (
      extracted.eligibility_checklist as Record<string, unknown>[]
    ).map((e) => ({
      question: String(e?.question ?? ''),
      field: String(e?.field ?? 'other'),
      dealbreaker: Boolean(e?.dealbreaker),
      source_context: e?.source_context != null ? String(e.source_context) : null,
    }));

    const bullets = (extracted.eligibility_checklist as Record<string, unknown>[])
      .map((e) => String(e?.question ?? '').trim())
      .filter(Boolean)
      .slice(0, 12);
    if (bullets.length > 0 && update.eligibility_criteria == null) {
      update.eligibility_criteria = bullets.join('\n');
    }
  }

  if (Object.keys(parsed).length > 0) {
    update.solicitation_parsed = parsed;
  }

  if (extracted.hidden_requirements && Array.isArray(extracted.hidden_requirements)) {
    update.hidden_requirements = (extracted.hidden_requirements as Record<string, unknown>[]).map(
      (h) => ({
        requirement: typeof h === 'string' ? h : String(h?.requirement ?? ''),
        severity: typeof h === 'string' ? 'important' : String(h?.severity ?? 'important'),
        source_context:
          typeof h === 'object' && h?.source_context != null ? String(h.source_context) : null,
      }),
    );
  }

  if (extracted.expected_awards !== undefined && extracted.expected_awards !== null) {
    update.expected_awards = extracted.expected_awards;
  }

  if (extracted.cost_sharing !== undefined) {
    update.cost_sharing = extracted.cost_sharing;
  }

  const fin = extracted.financials as Record<string, unknown> | undefined;
  if (fin && typeof fin === 'object') {
    const awardFloor = fin.award_floor ?? fin.min_award;
    const awardCeiling = fin.award_ceiling ?? fin.budget_limit;
    if (typeof awardFloor === 'number' && Number.isFinite(awardFloor)) {
      update.amount_min = awardFloor;
    }
    if (typeof awardCeiling === 'number' && Number.isFinite(awardCeiling)) {
      update.amount_max = awardCeiling;
    }
    // Never overwrite amount_max with fin.total_available; keep total_available in solicitation_parsed.financials.
  }

  return update;
}
