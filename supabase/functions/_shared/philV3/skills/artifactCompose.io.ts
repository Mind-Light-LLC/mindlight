/**
 * Pure half of the artifact-compose skills (Edge / Deno runtime).
 *
 * One skill exists per artifact template, and this file holds everything about
 * them that is decidable without I/O: whether a message is asking for this
 * document, which of its sections the org can actually fill, and the two strings
 * a staged turn renders.
 *
 * WHY COVERAGE IS RESTATED HERE rather than imported from `templatePlan.ts`.
 * That module is client code and this is Deno; the same wall that makes the
 * generator restate `EVIDENCE_KINDS` and `DISCIPLINES` applies. What is restated
 * is deliberately the SMALLEST thing that works: a section is covered when the
 * org has at least `minEvidence` records across the kinds it requires. The Edge
 * never plans a document and never composes one, so the richer `SectionOutcome`
 * vocabulary stays on the client where the composer reads it.
 *
 * WHAT THIS SKILL DOES NOT DO IS THE POINT. It reports counts and stages. Every
 * sentence that asserts an org fact is composed client-side by `composeArtifact`
 * and sealed there against the row it came from. Letting the chat turn write the
 * document would make the citation exactly as trustworthy as the model that
 * wrote the sentence it hangs on, which is the inversion the whole artifact
 * spine exists to avoid.
 *
 * No cross-runtime import. No `any`. No em dashes.
 */

import type { ArtifactTemplate, TemplateSection } from '../templates/contracts.generated.ts';

/** How many resolved records the org has, per evidence kind. */
export type EvidenceCounts = Readonly<Record<string, number>>;

export interface SectionCoverage {
  key: string;
  heading: string;
  covered: boolean;
  /** True when the template says an empty section must stop the document. */
  blocking: boolean;
}

export interface TemplateCoverage {
  sections: SectionCoverage[];
  covered: SectionCoverage[];
  missing: SectionCoverage[];
  /** Set when a `block` section has nothing behind it. The skill abstains. */
  blockedBy: SectionCoverage | null;
}

function available(section: TemplateSection, counts: EvidenceCounts): number {
  return section.requires.reduce((sum, kind) => sum + (counts[kind] ?? 0), 0);
}

export function summarizeCoverage(
  template: ArtifactTemplate,
  counts: EvidenceCounts,
): TemplateCoverage {
  const sections: SectionCoverage[] = template.sections.map((section) => ({
    key: section.key,
    heading: section.heading,
    // A section requiring nothing is prose and is always considered covered:
    // there is no record to be missing, and the person writes it.
    covered: section.minEvidence === 0 || available(section, counts) >= section.minEvidence,
    blocking: section.onMissing === 'block',
  }));

  const covered = sections.filter((s) => s.covered);
  const missing = sections.filter((s) => !s.covered);
  return {
    sections,
    covered,
    missing,
    blockedBy: missing.find((s) => s.blocking) ?? null,
  };
}

/**
 * Does this message ask for this document?
 *
 * The `/<slug>` token is routed by the registry from `contract.slash` and
 * never reaches here, so this predicate is only for natural phrasing. It is kept
 * narrow on purpose: it requires the template's own words, so two templates
 * cannot both claim a turn and a passing mention of "the meeting" does not
 * compose minutes.
 */
export function matchesTemplateIntent(text: string, template: ArtifactTemplate): boolean {
  const normalized = text.toLowerCase();
  const title = template.title.toLowerCase();
  if (!normalized.includes(title)) return false;
  // A verb, so "where are the meeting minutes" reads as a question about an
  // existing one rather than a request to build a new one.
  return /\b(make|build|draft|create|generate|write|put together|start)\b/.test(normalized);
}

function list(items: string[]): string {
  if (items.length === 0) return '';
  if (items.length === 1) return items[0];
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/**
 * The RESULT LINE. One sentence stating what was staged, per the skill contract:
 * conversational prose belongs on the staged card, not here.
 */
export function renderStagedLine(template: ArtifactTemplate, coverage: TemplateCoverage): string {
  const filled = coverage.covered.length;
  const total = coverage.sections.length;
  return `Staged a ${template.title.toLowerCase()} with ${filled} of ${total} sections backed by your records.`;
}

/** The conversational prose that rides the staged card. */
export function renderStagedProse(template: ArtifactTemplate, coverage: TemplateCoverage): string {
  const opening = `I can put together your ${template.title.toLowerCase()} from what is in the workspace.`;
  if (coverage.missing.length === 0) {
    return `${opening} Every section has records behind it. Approve and I will write it into your files, with each figure traced back to the record it came from.`;
  }
  const headings = list(coverage.missing.map((s) => s.heading.toLowerCase()));
  const plural = coverage.missing.length === 1 ? 'section' : 'sections';
  return (
    `${opening} The ${plural} for ${headings} will say the workspace has nothing recorded yet ` +
    `rather than being left out, so a reader can tell an empty section from a missing one. ` +
    `Approve and I will write it into your files.`
  );
}

/** What a blocked template says instead of staging. */
export function renderBlockedLine(template: ArtifactTemplate, blockedBy: SectionCoverage): string {
  return (
    `I cannot build the ${template.title.toLowerCase()} yet: "${blockedBy.heading}" has no records ` +
    `behind it, and this template treats that section as required.`
  );
}
