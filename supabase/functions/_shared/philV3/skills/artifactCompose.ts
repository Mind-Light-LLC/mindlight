/**
 * Phil artifact-compose skills (Edge / Deno runtime).
 *
 * ONE SKILL PER ARTIFACT TEMPLATE, built from `TEMPLATE_SKILL_CONTRACTS`, which
 * the template generator derives from the same frontmatter as the template
 * itself. This is what makes `/meeting-minutes` work in chat.
 *
 * There is no board-report template. The board document is the Report Studio
 * board package under Finance > Reporting (decided 2026-09-23), and a second
 * board report composed from chat would be a parallel document with its own
 * numbers.
 *
 * Before this, the two registries had never met. `ARTIFACT_TEMPLATES` lived in
 * the Edge tree and nothing imported it into a skill, so the composer was
 * reachable only from a surface nobody had built and the token fell through to
 * `assist`. Generating the skill contract from the template manifest makes
 * "every template is invocable" true by construction: there is no step where a
 * person has to remember to add one, and no way to ship a template without a
 * route to it.
 *
 * A `commits_on_approve` skill that STAGES and never writes. `run()` counts the
 * org's evidence, reports which sections it can back and which it cannot, and
 * stages an `artifact-compose` action. Approval executes client-side, where
 * `composeArtifact` builds the document and seals each cited sentence against
 * the row it quotes.
 *
 * THE SPLIT IS THE TRUST MODEL, not a layering preference. If this turn wrote
 * the document, the model that chose the sentence would also be choosing its
 * citation, and a citation is only worth what the thing attaching it knows. The
 * chat turn therefore never sees a donation, an outcome or a transaction: it
 * sees counts. Every figure enters the document from the row, client-side.
 *
 * Makes NO provider call. Coverage is arithmetic over counts, so there is
 * nothing here for a model to get wrong and nothing to spend a token on.
 *
 * No cross-runtime import. No `any`. No em dashes.
 */

import type {
  Skill,
  SkillCommit,
  SkillDraft,
  SkillMessage,
  SkillRunArgs,
  SkillSession,
} from '../mod.ts';
import { ARTIFACT_TEMPLATES, type ArtifactTemplate } from '../templates/contracts.generated.ts';
import { TEMPLATE_SKILL_CONTRACTS } from '../templates/skillContracts.generated.ts';
import type { ArtifactComposePort } from './artifactCompose.port.ts';
import {
  matchesTemplateIntent,
  renderBlockedLine,
  renderStagedLine,
  renderStagedProse,
  summarizeCoverage,
} from './artifactCompose.io.ts';

/** A plain completed turn: no stage, no claims, no citations. */
function plainDraft(text: string): SkillDraft {
  return {
    text,
    reasoningSummary: null,
    citations: [],
    assertedClaims: [],
    taskActions: [],
    draftAction: null,
    abstained: null,
  };
}

/** The distinct evidence kinds a template's sections draw on. */
function templateKinds(template: ArtifactTemplate): string[] {
  return [...new Set(template.sections.flatMap((section) => section.requires))].sort();
}

function createTemplateSkill(template: ArtifactTemplate, port: ArtifactComposePort): Skill {
  const contract = TEMPLATE_SKILL_CONTRACTS.find((c) => c.slash === template.slug);
  if (!contract) {
    // Unreachable while both files come from the same generator run, which
    // `templates:contracts:check` enforces at merge. Loud rather than silent:
    // a template with no contract would be a document with no way in.
    throw new Error(`No generated skill contract for template '${template.slug}'`);
  }

  return {
    contract,

    /**
     * Natural phrasing only. The `/<slug>` token is routed by the registry
     * from `contract.slash` and never reaches a predicate.
     */
    match(message: SkillMessage, _session: SkillSession): boolean {
      return matchesTemplateIntent(message.text, template);
    },

    async run(args: SkillRunArgs): Promise<SkillDraft> {
      const kinds = templateKinds(template);
      const counts =
        kinds.length > 0 ? await port.countEvidence(args.session.nonprofitId, kinds) : {};
      const coverage = summarizeCoverage(template, counts);

      // A `block` section with nothing behind it stops the document. Staging one
      // anyway would put a card in front of a person for something that cannot
      // be built.
      if (coverage.blockedBy) {
        return plainDraft(renderBlockedLine(template, coverage.blockedBy));
      }

      return {
        text: renderStagedLine(template, coverage),
        reasoningSummary: null,
        // Counts of the caller's own records assert nothing about the org's work
        // that needs sourcing, and the document's real claims are cited
        // client-side at composition. This turn carries no factual claims.
        citations: [],
        assertedClaims: [],
        taskActions: [],
        draftAction: {
          kind: 'artifact_compose',
          action: 'artifact-compose',
          payload: {
            templateSlug: template.slug,
            title: template.title,
            filing: template.filing,
            sections: coverage.sections.map((s) => ({
              key: s.key,
              heading: s.heading,
              covered: s.covered,
            })),
          },
          missing: coverage.missing.map((s) => s.heading),
          prose: renderStagedProse(template, coverage),
        },
        abstained: null,
      };
    },

    /**
     * Pass-through: approval executes client-side via the `artifact-compose`
     * assistant action, which resolves the evidence, composes the document and
     * saves it. This skill must never be the thing that writes.
     */
    commit(draft: SkillDraft, _session: SkillSession): Promise<SkillCommit> {
      return Promise.resolve({
        text: draft.text,
        citations: draft.citations,
        taskActions: draft.taskActions ?? [],
        draftAction: draft.draftAction ?? null,
        blocks: draft.blocks ?? [],
      });
    },
  };
}

/**
 * Every artifact template, as a routable skill. Registered as a block so adding
 * a template markdown file is the whole job of shipping a new document type.
 */
export function createArtifactComposeSkills(port: ArtifactComposePort): Skill[] {
  return ARTIFACT_TEMPLATES.map((template) => createTemplateSkill(template, port));
}
