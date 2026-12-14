/**
 * Gates field-report review UI visibility only. NEVER an authorization input:
 * the queue is read through the field-proposal-review Edge function, which
 * re-derives membership and seniority from the JWT, and the browser holds no
 * write grant on public.program_field_proposals. A flipped flag can reveal the
 * surface and can never grant the right to accept a report into the record.
 *
 * Gated separately from the outbound flag on purpose. The two queues share a
 * home in Approvals, but coupling their visibility would mean turning on
 * outbound mail in order to review a field report, which are unrelated
 * decisions.
 *
 * Default ON since 2026-09-24. The SMS field-capture loop (a worker texts an
 * outcome, a manager confirms it here, it enters the funder report) is the
 * product, not an experiment, and a surface nobody can see cannot close it.
 * The first version resolved false unless the literal '1' was set, and that
 * variable was set in no deploy config, so the tab was off in production while
 * the whole chain behind it was live. The flag is now an OFF switch: only the
 * literal '0' hides it, mirroring outboundFlags.ts.
 */
export function isFieldReportReviewEnabled(): boolean {
  return import.meta.env.VITE_FIELD_REPORT_REVIEW !== '0';
}
