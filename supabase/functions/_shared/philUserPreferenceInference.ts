/**
 * Maps dashboard `philSettings` (responseLength, proactivity) to Gemini caps and prompt directives.
 * Keeps moderate feeling forward-leaning by default; proactive adds stronger execution/draft posture.
 */

export type ResponseLengthKey = 'concise' | 'balanced' | 'detailed';
export type ProactivityKey = 'minimal' | 'moderate' | 'proactive';

export function normalizeResponseLength(value: unknown): ResponseLengthKey {
  const s = String(value ?? 'balanced')
    .trim()
    .toLowerCase();
  if (s === 'concise' || s === 'detailed' || s === 'balanced') return s;
  return 'balanced';
}

export function normalizeProactivity(value: unknown): ProactivityKey {
  const s = String(value ?? 'moderate')
    .trim()
    .toLowerCase();
  if (s === 'minimal' || s === 'moderate' || s === 'proactive') return s;
  return 'moderate';
}

/**
 * Token ceilings for the main workflow completion call — scales with concise/balanced/detailed.
 */
export function resolvePhilMaxOutputTokens(params: {
  responseLength?: unknown;
  requestedMode: 'assist' | 'tactical';
}): number {
  const rl = normalizeResponseLength(params.responseLength);
  if (params.requestedMode === 'assist') {
    const assist: Record<ResponseLengthKey, number> = {
      concise: 896,
      balanced: 2048,
      detailed: 3072,
    };
    return assist[rl];
  }
  const tactical: Record<ResponseLengthKey, number> = {
    concise: 2304,
    balanced: 4096,
    detailed: 8192,
  };
  return tactical[rl];
}

/**
 * Appended under STYLE in `buildWorkflowPrompt` so the model respects user prefs without breaking governance copy above.
 */
export function buildPhilStyleAppendix(philSettings?: Record<string, unknown> | null): string {
  const rl = normalizeResponseLength(philSettings?.responseLength);
  const pr = normalizeProactivity(philSettings?.proactivity);

  const verbosity =
    rl === 'concise'
      ? 'Keep outputs compact: lead with the conclusion, short bullets only when they help, minimal preamble.'
      : rl === 'detailed'
        ? 'Provide depth: structured sections, tradeoffs, and leadership-ready nuance where relevant.'
        : 'Balanced length: scannable and actionable — enough detail to decide without walls of text.';

  const initiative =
    pr === 'minimal'
      ? 'Minimal initiative: answer the question directly first; at most one optional next step at the end.'
      : pr === 'moderate'
        ? 'Moderate initiative (default): lean in hard — lead with a short prioritized plan and concrete next steps (tasks, approvals to queue, drafts to review). This should feel distinctly proactive day-to-day; reserve broader execution/file-level drafting for Proactive. Stay in draft-and-approve; never imply writes already shipped.'
        : 'High initiative: propose a sequenced plan with owners/approvals where relevant, stronger draft language, and concrete technical/integration steps when applicable — including file-level or codebase-oriented proposals as drafts only (no repository writes). Prefer checklists. Still obey governance: no fabricated approvals or silent writes.';

  return `\nUSER PREFERENCES:\n- Verbosity (${rl}): ${verbosity}\n- Initiative (${pr}): ${initiative}\n`;
}
