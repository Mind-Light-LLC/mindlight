/**
 * @module features/artifacts/templates/templatePlan
 *
 * What a template can actually produce for one workspace, given the evidence
 * that resolved.
 *
 * This is the honesty layer of the registry. A template declares sections and
 * what each needs; this decides, per section, whether it can be filled, must
 * state its own absence, should be dropped, or blocks the document entirely.
 *
 * WHY `state` IS THE DEFAULT, and the reason it is a product decision rather
 * than a formatting one: silently omitting a section is how a board report comes
 * to imply a program had no outcomes when nobody ever recorded any. The reader
 * cannot tell "nothing happened" from "nothing was entered", and the second is
 * the one they could act on. Making absence visible is the same rule the
 * citation verdicts follow, where `unresolved` is reported rather than hidden.
 *
 * Pure. No I/O, no React. The caller resolves evidence through `@api` and hands
 * the counts in, so this is testable without a database and cannot itself widen
 * what a template may read.
 */

import type { ArtifactTemplate, TemplateSection } from './templates.generated';

/** What will happen to one section when the document is built. */
export type SectionOutcome =
  /** Enough evidence resolved; the section will be written from it. */
  | 'fill'
  /** Nothing resolved, and the section will say so in the document. */
  | 'state-absence'
  /** Nothing resolved, and the section is dropped. */
  | 'omit'
  /** Nothing resolved, and the whole document is refused. */
  | 'block'
  /** The section declares no evidence: ordinary prose a person writes. */
  | 'prose';

/** One section's verdict, with the numbers behind it. */
export interface SectionPlan {
  key: string;
  heading: string;
  outcome: SectionOutcome;
  /** How many records resolved across this section's required kinds. */
  available: number;
  /** How many it needed. */
  required: number;
  /** Kinds that contributed nothing, so a UI can say what to go and enter. */
  missingKinds: string[];
}

/** The whole document's plan. */
export interface TemplatePlan {
  slug: string;
  title: string;
  sections: SectionPlan[];
  /** True when at least one `block` section has nothing to stand on. */
  blocked: boolean;
  /** Sections that will actually appear in the document. */
  renderable: SectionPlan[];
  /** Distinct kinds no section could fill, deduped, for a single "add this" nudge. */
  missingKinds: string[];
}

/** Count of resolved evidence records per kind, for one workspace. */
export type EvidenceCounts = Readonly<Record<string, number>>;

function planSection(section: TemplateSection, counts: EvidenceCounts): SectionPlan {
  const base = { key: section.key, heading: section.heading };

  // A section with no declared requirement is prose. It is never blocked and
  // never reports absence, because there is nothing it was supposed to have.
  if (section.requires.length === 0) {
    return { ...base, outcome: 'prose', available: 0, required: 0, missingKinds: [] };
  }

  const available = section.requires.reduce((sum, kind) => sum + (counts[kind] ?? 0), 0);
  const missingKinds = section.requires.filter((kind) => (counts[kind] ?? 0) === 0);

  // `minEvidence: 0` with a declared requirement means "use it if it is there".
  // Such a section fills whenever anything resolved and otherwise follows its
  // onMissing, which is what lets minutes fold in updates without demanding them.
  const required = section.minEvidence;
  if (available > 0 && available >= required) {
    return { ...base, outcome: 'fill', available, required, missingKinds };
  }

  const outcome: SectionOutcome =
    section.onMissing === 'omit'
      ? 'omit'
      : section.onMissing === 'block'
        ? 'block'
        : 'state-absence';
  return { ...base, outcome, available, required, missingKinds };
}

/**
 * Plan a template against what resolved.
 *
 * Takes COUNTS rather than records on purpose: planning needs to know how much
 * evidence exists, never what it says, so this layer cannot leak a donor name or
 * a figure into a decision about document structure.
 */
export function planTemplate(template: ArtifactTemplate, counts: EvidenceCounts): TemplatePlan {
  const sections = template.sections.map((section) => planSection(section, counts));
  const renderable = sections.filter((s) => s.outcome !== 'omit' && s.outcome !== 'block');
  const missing = new Set<string>();
  for (const section of sections) {
    if (section.outcome === 'fill' || section.outcome === 'prose') continue;
    for (const kind of section.missingKinds) missing.add(kind);
  }
  return {
    slug: template.slug,
    title: template.title,
    sections,
    blocked: sections.some((s) => s.outcome === 'block'),
    renderable,
    missingKinds: [...missing],
  };
}

/**
 * Every evidence kind a template could ever ask for.
 *
 * The caller resolves exactly these, so planning costs one resolve per document
 * rather than one per section.
 */
export function templateEvidenceKinds(template: ArtifactTemplate): string[] {
  return [...new Set(template.sections.flatMap((section) => section.requires))];
}

/**
 * A short, plain sentence for a blocked document.
 *
 * Names what to go and add rather than reporting a failure, because a blocked
 * template is nearly always a workspace that has not been filled in yet.
 */
export function blockedReason(plan: TemplatePlan): string | null {
  if (!plan.blocked) return null;
  const kinds = plan.sections.filter((s) => s.outcome === 'block').flatMap((s) => s.missingKinds);
  const unique = [...new Set(kinds)];
  if (unique.length === 0) return `${plan.title} needs data that is not in your workspace yet.`;
  return `${plan.title} needs ${unique.join(' or ')} data before it can be written.`;
}
