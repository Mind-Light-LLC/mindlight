/**
 * The post-award half of the NOFO parse: what the funder requires AFTER the
 * award, turned into `kind: 'reporting'` requirement rows.
 *
 * Split from `buildRequirementsFromExtract` because it answers a different
 * question. Every other requirement kind describes what an org owes BEFORE it
 * presses submit; these describe what it owes for as long as it operates the
 * grant, which is the stretch the workspace previously could not see at all.
 *
 * The rule that shapes this whole module: **a post-award due date is usually a
 * rule, not a date.** Real NOFO wording on prod reads "annually", "no later than
 * 90 days prior to the end of the current budget period", "within 120 days
 * following expiration". None of that can be resolved into a calendar date at
 * research time, because the award period is not known yet. So the wording is
 * kept verbatim and a date is only ever carried through when the NOFO printed
 * one. A deadline invented from a cadence is worse than no deadline, because
 * somebody will plan against it.
 *
 * Pure and IO-free.
 */

/** One post-award reporting obligation the parser surfaced. */
export interface ReportingEntry {
  report?: string | null;
  type?: string | null;
  cadence?: string | null;
  /** Verbatim NOFO wording for when it is due, when the timing is a rule. */
  due_rule?: string | null;
  /** Set ONLY when the NOFO printed a calendar date. */
  due_date?: string | null;
  submitted_via?: string | null;
}

/** A post-award obligation with no schedule attached. */
export interface PostAwardObligation {
  requirement?: string | null;
  type?: string | null;
}

export interface PostAwardBlock {
  reporting_frequency?: string | null;
  closeout_period?: string | null;
  reporting_deadlines?: ReportingEntry[] | null;
  requirements?: PostAwardObligation[] | null;
}

/** A row to be pushed as `kind: 'reporting'`. */
export interface ReportingRow {
  label: string;
  value: string | null;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function cleanText(value: unknown): string | null {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * The schedule sentence shown under a report's name. Prefers a real date, falls
 * back to the NOFO's own wording, and never converts one into the other.
 */
function reportingValue(entry: ReportingEntry): string | null {
  const parts: string[] = [];
  const cadence = cleanText(entry.cadence);
  if (cadence) parts.push(cadence);

  const dueDate = cleanText(entry.due_date);
  const dueRule = cleanText(entry.due_rule);
  if (dueDate) parts.push(`due ${dueDate}`);
  else if (dueRule) parts.push(`due ${dueRule}`);

  const via = cleanText(entry.submitted_via);
  if (via) parts.push(`submitted via ${via}`);

  return parts.length > 0 ? parts.join(', ') : null;
}

/**
 * Reporting rows from both parsers, in the order a team meets them: the
 * scheduled reports first, then the standing obligations, then the frequency and
 * closeout summary lines when a thin parse produced only those.
 *
 * Two sources because two functions read the NOFO. `parse-rfp-intake` returns
 * `post_award.reporting_deadlines`; `nofo-parser` returns `post_award_reporting`;
 * on any given intake either can be the one that succeeded. The same report seen
 * by both collapses on its label rather than listing twice. An absent block
 * yields nothing rather than a placeholder.
 */
export function buildReportingRequirements(
  postAward: PostAwardBlock | null | undefined,
  eligibilityReporting: unknown,
): ReportingRow[] {
  const pa = isObject(postAward) ? (postAward as PostAwardBlock) : {};
  const rows: ReportingRow[] = [];
  const seen = new Set<string>();

  const addSchedule = (entries: unknown): void => {
    if (!Array.isArray(entries)) return;
    for (const entry of entries) {
      if (!isObject(entry)) continue;
      const typed = entry as ReportingEntry;
      const label = cleanText(typed.report) ?? cleanText(typed.type);
      if (!label) continue;
      const key = label.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      rows.push({ label, value: reportingValue(typed) });
    }
  };

  addSchedule(pa.reporting_deadlines);
  addSchedule(eligibilityReporting);

  const obligations = Array.isArray(pa.requirements) ? pa.requirements : [];
  for (const entry of obligations) {
    if (!isObject(entry)) continue;
    const typed = entry as PostAwardObligation;
    const label = cleanText(typed.requirement);
    if (!label) continue;
    const key = label.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push({ label, value: cleanText(typed.type) });
  }

  // Only when neither parser gave anything structured: keep the summary strings
  // rather than dropping the one signal a thin parse produced.
  if (rows.length === 0) {
    const frequency = cleanText(pa.reporting_frequency);
    if (frequency) rows.push({ label: 'Reporting frequency', value: frequency });
    const closeout = cleanText(pa.closeout_period);
    if (closeout) rows.push({ label: 'Closeout period', value: closeout });
  }

  return rows;
}
