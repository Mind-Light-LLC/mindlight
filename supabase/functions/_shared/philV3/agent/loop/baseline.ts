import { ASSIST_CAPS, boundContextSnippet, type PerceiveSnapshot } from '../../skills/assist.io.ts';
import { buildPlanLine } from '../../../planEntitlements.ts';
import { buildStageContextPack, serializeCrossPillar } from '../baselineCrossPillar.ts';
import type { RetrievedSource } from '../types.ts';

export interface SerializeBaselineOptions {
  /**
   * True when `system` already carries Layer 2 (`buildStableOrgMemorySnapshot`),
   * omitting the duplicated org bio and active program descriptions while keeping
   * a 1-line citation anchor, workspace plan line, and operational delta.
   */
  readonly omitLayer2OrgAndPrograms?: boolean;
}

/**
 * Serialize the baseline perceive snapshot into a bounded context string the model
 * reads as its initial grounding. Honest framing only (org identity, coverage,
 * Mission Ledger snippets); never an invented figure. Pure; never throws.
 */
export function serializeBaseline(
  baseline: PerceiveSnapshot,
  opts?: SerializeBaselineOptions,
): string {
  const omitLayer2 = opts?.omitLayer2OrgAndPrograms === true;
  const lines: string[] = [];
  const org = baseline.snapshot.organization;
  if (org) {
    if (omitLayer2) {
      lines.push(
        `Organization record loaded in system snapshot (cite as [nonprofit:${org.id}]); active programs cite as [program:<id>].`,
      );
      const planLine = buildPlanLine(org.planType, org.subscriptionStatus);
      if (planLine.length > 0) lines.push(planLine);
    } else {
      lines.push(`Organization: ${org.name}.`);
      const mission = (org.mission ?? '').trim();
      if (mission.length > 0) lines.push(`Mission: ${mission}`);
      const location = (org.location ?? '').trim();
      if (location.length > 0) lines.push(`Location: ${location}`);
      const fyEnd = (org.fiscalYearEnd ?? '').trim();
      if (fyEnd.length > 0) {
        lines.push(
          `Configured fiscal year end (configured in organization settings, unconfirmed against external filings unless corroborated): ${fyEnd}.`,
        );
      }
      // Identity facts the perceive port already loads. Before these lines the
      // model answered sector-shaped questions (grant fit, "normal for our
      // size?", revenue-tied compliance thresholds) from mission prose alone.
      const category = (org.category ?? '').trim();
      if (category.length > 0) lines.push(`Sector / category: ${category}.`);
      // `nonprofits.annual_revenue` mixes Form 990 filings and reported totals without
      // a verified GAAP period, so keep it distinct from audited financial statements.
      if (typeof org.annualBudget === 'number' && Number.isFinite(org.annualBudget)) {
        lines.push(
          `Revenue on record (size signal, not a funder-facing budget figure): $${Math.round(org.annualBudget).toLocaleString('en-US')}. Frame with clear provenance as reported or IRS Form 990 revenue on file, distinct from audited financial statements; use audited financial statements or live books when available in the organization corpus.`,
        );
      }
      if (typeof org.foundedYear === 'number' && Number.isFinite(org.foundedYear)) {
        lines.push(`Founded: ${org.foundedYear}.`);
      }
      const ein = (org.ein ?? '').trim();
      if (ein.length > 0) lines.push(`EIN: ${ein}.`);
      const digest = [org.description, org.issue, org.solution]
        .map((s) => (s ?? '').trim())
        .filter((s) => s.length > 0)
        .join(' ');
      if (digest.length > 0) {
        lines.push(`About: ${digest.length > 480 ? digest.slice(0, 480) : digest}`);
      }
      // What this workspace's plan includes. `plan_type` rode the snapshot for
      // months and never reached the model, so plan questions were answered from
      // priors. Capability words only, never a meter (planEntitlements.ts). Empty
      // for a stored plan value this runtime does not recognise.
      const planLine = buildPlanLine(org.planType, org.subscriptionStatus);
      if (planLine.length > 0) lines.push(planLine);
      // The org's own record is a CITABLE source (sourcesFromBaseline registers it
      // as [nonprofit:<id>]), so identity/mission claims can survive cite-or-strip
      // instead of every org-record sentence being unmarkable. Same id-shown-inline
      // pattern the outcome rows use.
      const hasRecordFacts =
        (org.mission ?? '').trim().length > 0 ||
        digest.length > 0 ||
        fyEnd.length > 0 ||
        ein.length > 0 ||
        (typeof org.annualBudget === 'number' && Number.isFinite(org.annualBudget));
      if (hasRecordFacts) {
        lines.push(`(cite facts from the organization record above as [nonprofit:${org.id}])`);
      }
    }
  }
  const rollup = baseline.snapshot.orgRollup;
  if (rollup) {
    lines.push(
      `Active programs: ${rollup.activePrograms}. Open grant applications: ` +
        `${rollup.openGrantApplications}. Awarded grant applications: ` +
        `${rollup.awardedGrantApplications}.`,
    );
  }
  if (!omitLayer2) {
    const programLines = (baseline.snapshot.programs ?? [])
      .slice(0, 12)
      .filter((p) => (p.name ?? '').trim().length > 0 && Boolean(p.id))
      .map((p) => {
        const desc = (p.description ?? '').trim();
        const detail = desc.length > 0 ? `: ${boundContextSnippet(desc)}` : '';
        return `- ${p.name.trim()}${detail} (id: ${p.id})`;
      });
    if (programLines.length > 0) {
      lines.push('Programs in workspace (cite a program as [program:<id>] using the id shown):');
      lines.push(...programLines);
    }
  }
  const connectorStatusText = (baseline.connectorStatusText ?? '').trim();
  if (connectorStatusText.length > 0) {
    lines.push('CONNECTOR STATUS:');
    lines.push(connectorStatusText);
  }
  // CAPPED. Before this slice the live aware path ran these two loops with no
  // bound while only the assist fallback applied ASSIST_CAPS, so the org that
  // did the MOST onboarding work pushed the largest unbounded block into every
  // turn and got the vaguest Phil. The symptom is undiagnosable from outside and
  // no metric in this repo would have shown it.
  for (const line of baseline.ledgerSnippets.ledger.slice(0, ASSIST_CAPS.ledger)) {
    if (line.snippet.trim().length > 0) lines.push(boundContextSnippet(line.snippet.trim()));
  }
  // Outcome targets. These rows were always fetched and always resolvable as
  // [outcome:<id>] citations in the turn retrieval set, but the model never saw
  // them, so impact questions abstained or paraphrased mission text. The id is
  // shown inline exactly like a read-tool payload row shows its id, so a cited
  // claim about a metric survives cite-or-strip.
  const outcomeLines = baseline.ledgerSnippets.outcomes
    .slice(0, ASSIST_CAPS.outcomes)
    .filter((line) => line.snippet.trim().length > 0)
    .map((line) => {
      const id = line.citation?.kind === 'outcome' ? line.citation.outcomeId : '';
      const snippet = boundContextSnippet(line.snippet.trim());
      return id.length > 0 ? `- ${snippet} (id: ${id})` : `- ${snippet}`;
    });
  if (outcomeLines.length > 0) {
    lines.push('Outcome targets (cite a specific metric as [outcome:<id>] using the id shown):');
    lines.push(...outcomeLines);
  }
  const stagePack = buildStageContextPack(baseline);
  lines.push(...stagePack.lines);
  // The cross-pillar rollup the turn already computed and used to discard. Zero
  // new database reads: `buildCrossPillarRollup` runs in perceivePort over rows
  // already in memory. Fail-soft, so a null rollup leaves today's behavior.
  lines.push(
    ...serializeCrossPillar(baseline.snapshot.crossPillarRollup, baseline.snapshot.programs ?? []),
  );
  if (lines.length === 0) {
    return 'No baseline organization data is loaded yet (the organization may be new or empty).';
  }
  return `Baseline organization context:\n${lines.join('\n')}`;
}

/**
 * Map the baseline perceive snapshot to the turn retrieval set. Mission Ledger
 * snippets carry their resolvable `ledger` citation (a row-addressable org-claim
 * anchor the turn verifier can resolve); identity / rollup framing carries
 * `citation: null`. Pure; never throws.
 */
export function sourcesFromBaseline(baseline: PerceiveSnapshot): RetrievedSource[] {
  const out: RetrievedSource[] = [];
  // The org's own `nonprofits` row, as a citable source. Until 2026-08-11 the
  // baseline contributed ONLY ledger + outcome citations, so with an empty
  // Mission Ledger (the live norm; one mission row exists across all orgs) a
  // sentence about the org's own mission or work could never resolve a marker
  // and the whole turn abstained as ungrounded. The `nonprofit` citation kind
  // has been in the closed set all along; the baseline just never minted it.
  const org = baseline.snapshot.organization;
  if (org) {
    const fyPart = (org.fiscalYearEnd ?? '').trim();
    const einPart = (org.ein ?? '').trim();
    const revPart =
      typeof org.annualBudget === 'number' && Number.isFinite(org.annualBudget)
        ? `Revenue on record: $${Math.round(org.annualBudget).toLocaleString('en-US')}.`
        : '';
    const identity = [
      org.mission,
      org.description,
      fyPart ? `Fiscal year end: ${fyPart}.` : '',
      einPart ? `EIN: ${einPart}.` : '',
      revPart,
    ]
      .map((s) => (s ?? '').trim())
      .filter((s) => s.length > 0)
      .join(' ');
    if (identity.length > 0) {
      out.push({
        label: 'baseline',
        snippet: boundContextSnippet(`Organization record for ${org.name}: ${identity}`),
        citation: { kind: 'nonprofit', nonprofitId: org.id },
      });
    }
  }
  for (const prog of baseline.snapshot.programs ?? []) {
    const name = (prog.name ?? '').trim();
    if (name.length === 0 || !prog.id) continue;
    const desc = (prog.description ?? '').trim();
    out.push({
      label: 'baseline',
      snippet: boundContextSnippet(
        desc.length > 0 ? `Program ${name}: ${desc}` : `Program ${name}`,
      ),
      citation: { kind: 'program', programId: prog.id },
    });
  }
  for (const line of baseline.ledgerSnippets.ledger) {
    if (line.snippet.trim().length === 0) continue;
    out.push({
      label: 'baseline',
      snippet: line.snippet.trim(),
      citation: line.citation,
    });
  }
  for (const line of baseline.ledgerSnippets.outcomes) {
    if (line.snippet.trim().length === 0) continue;
    out.push({
      label: 'baseline',
      snippet: line.snippet.trim(),
      citation: line.citation,
    });
  }
  const stagePack = buildStageContextPack(baseline);
  for (const entry of stagePack.sources) {
    out.push({
      label: 'baseline',
      snippet: entry.snippet,
      citation: entry.citation,
    });
  }
  return out;
}
