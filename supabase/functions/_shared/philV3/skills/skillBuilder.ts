/**
 * Phil skill_builder skill (Edge / Deno runtime).
 *
 * Conversational skill creation: "build me a skill that writes our volunteer
 * spotlight" becomes a DRAFT `PhilSkillRecipe` staged for human approval. A
 * `commits_on_approve` skill: the chat loop STAGES the draft recipe on
 * `envelope.artifacts.draftAction` (kind `skill_builder`) and writes NOTHING;
 * the INSERT into `phil_org_skills` happens only in the entrypoint's
 * `skill_builder` commit action after an explicit approval, through
 * `commit()` on the injected port.
 *
 * The drafted recipe is model-produced but NEVER trusted as-is: the reply is
 * parsed through the SAME strict `parsePhilSkillRecipe` validator the org
 * loader uses (bounds, closed source list, slug shape), the origin is forced
 * to `org`, and a slug collision with a built-in recipe or an existing org
 * skill abstains rather than shadowing. The skill makes NO factual claim
 * about the org (the recipe is a proposal, not an assertion), so the
 * evidence gate is a structural no-op for it.
 *
 * Consumes the spine ONLY via sibling modules. No cross-runtime import. No
 * `any`. No em dashes.
 */

import { modelForTier } from '../mod.ts';
import type {
  Skill,
  SkillCommit,
  SkillContract,
  SkillDraft,
  SkillMessage,
  SkillRunArgs,
  SkillSession,
} from '../mod.ts';
import {
  leadingSlashToken,
  parsePhilSkillRecipe,
  stripLeadingSlashToken,
  RECIPE_BOUNDS,
  type PhilSkillRecipe,
} from './recipe.io.ts';
import { BUILT_IN_SKILL_RECIPES } from './recipeCatalog.ts';
import { SKILL_WORKSPACE_ORDER } from './workspace.ts';
import { SKILL_BUILDER_CONTRACT } from './contracts.generated.ts';

/** The staged draftAction kind the client card + commit endpoint match on. */
export const SKILL_BUILDER_ACTION_KIND = 'skill_builder';

/** The composer slash id. */
export const SKILL_BUILDER_SLUG = 'skill-builder';

/** Bound on the recipe-drafting model call. */
const SKILL_BUILDER_MAX_TOKENS = 1200;

/** Minimum usable description length (shorter asks WHAT to build). */
const MIN_REQUEST_LENGTH = 12;

/** Abstain copy. Names no domain, URL, or email; no em dashes. */
const ABSTAIN_NO_DESCRIPTION =
  'Tell me what the skill should produce and I will draft it. For example: ' +
  '"build me a skill that writes our monthly volunteer spotlight".';
const ABSTAIN_UNSHAPEABLE =
  'I could not shape that into a safe skill. Describe the document it should ' +
  'produce, who it is for, and what data it should draw on, then ask again.';

/** Keyword phrases the routing predicate recognizes (plus the /skill-builder token). */
const BUILDER_INTENT_KEYWORDS: readonly string[] = [
  'build me a skill',
  'build a skill',
  'create a skill',
  'make a skill',
  'new skill',
  'teach phil to',
];

/** The declarative contract. Pure metadata the registry, validator, and evals read. */
/** The injectable DB seam. The chat loop uses ONLY `slugExists`; the write runs in the entrypoint commit. */
export interface SkillBuilderPort {
  /** True when an active-or-draft org skill already claims this slug. False on doubt is NOT allowed: fail closed (true) on error. */
  slugExists(nonprofitId: string, slug: string): Promise<boolean>;
  /** The single audited write (entrypoint commit only). */
  insertOrgSkill(args: {
    nonprofitId: string;
    recipe: PhilSkillRecipe;
  }): Promise<{ inserted: boolean; alreadyExists: boolean }>;
}

/** Options the factory accepts: the env seam for `modelForTier`. */
export interface CreateSkillBuilderSkillOptions {
  env?: (key: string) => string | undefined;
}

const defaultEnv = (key: string): string | undefined => Deno.env.get(key);

/** An abstain draft: zero citations, zero asserted claims. */
function abstainDraft(reason: string): SkillDraft {
  return {
    text: reason,
    reasoningSummary: null,
    citations: [],
    assertedClaims: [],
    taskActions: [],
    draftAction: null,
    abstained: { reason },
  };
}

/** The recipe-drafting prompt: the schema, the bounds, and the honesty rules. */
export function buildSkillBuilderPrompt(request: string): { system: string; user: string } {
  const system =
    'You design a document-producing skill for a nonprofit workspace, as pure JSON data ' +
    '(a recipe). Reply ONLY with JSON of this exact shape: {"slug": string, "title": string, ' +
    '"description": string, "workspace": string, "intentVerbs": [string], "intentContexts": [string], ' +
    '"standDownWhen": [string], "sources": [string], "instructions": string, ' +
    '"outline": [string], "tone": string, "requiresGrounding": boolean, ' +
    '"declineWhen": [string]}. RULES: slug is lowercase kebab-case, 2 to 40 chars, and ' +
    'describes the document (like "volunteer-spotlight"). description is one line under ' +
    `${RECIPE_BOUNDS.descriptionMax} chars. workspace is where the skill belongs in the ` +
    `product and MUST be one of ${SKILL_WORKSPACE_ORDER.join(', ')}; pick the one whose team ` +
    'would reach for this document (a donor letter is "donors", a funder report is "grants", ' +
    'a board or volunteer document is "team"). sources may ONLY contain "ledger", "programs", ' +
    '"outcomes", "chunks" (the org data classes the skill may cite). intentContexts are ' +
    'SPECIFIC multiword phrases (like "volunteer spotlight"), never single common words. ' +
    `instructions (under ${RECIPE_BOUNDS.instructionsMax} chars) say what to produce and must ` +
    'tell the writer to keep org facts on the cited impact surface and never invent names, ' +
    'quotes, metrics, or dollar amounts. declineWhen lists honest conditions to refuse. ' +
    'requiresGrounding is true only when the document is meaningless without org data.';
  const user = `Design the skill for this request:\n${request}`;
  return { system, user };
}

/**
 * Parse + harden the model's recipe draft: force org origin and a fresh
 * version, then run the STRICT shared validator. Null when unshapeable. Pure.
 */
export function parseDraftedRecipe(text: string): PhilSkillRecipe | null {
  const trimmed = text.trim();
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) return null;
  let candidate: unknown;
  try {
    candidate = JSON.parse(trimmed.slice(start, end + 1));
  } catch {
    return null;
  }
  if (typeof candidate !== 'object' || candidate === null) return null;
  const withVersion = { ...(candidate as Record<string, unknown>), version: '1.0.0' };
  return parsePhilSkillRecipe(withVersion, 'org');
}

/** Human-readable staged summary: what the skill is and what approving does. */
export function renderStagedRecipeText(recipe: PhilSkillRecipe): string {
  const reads = recipe.sources.join(', ');
  const declines =
    recipe.declineWhen.length > 0 ? ` It declines when: ${recipe.declineWhen.join('; ')}.` : '';
  return (
    `I drafted a new skill: "${recipe.title}" (/${recipe.slug}). ${recipe.description}. ` +
    `It reads only: ${reads}. Facts it states must cite your data or they are removed.${declines} ` +
    'Approve to add it to your workspace; it will appear in the slash menu right away.'
  );
}

/**
 * The skill_builder commits_on_approve skill, parameterized by the injected
 * port. `run()` drafts and stages; the write lives ONLY in `commit()`, which
 * the chat loop never calls for this approval class.
 */
export function createSkillBuilderSkill(
  port: SkillBuilderPort,
  options: CreateSkillBuilderSkillOptions = {},
): Skill {
  const env = options.env ?? defaultEnv;

  return {
    contract: SKILL_BUILDER_CONTRACT,

    // The /skill-builder token routes deterministically; the keyword route is a
    // closed, specific phrase list. Pure, no I/O, no provider.
    match(message: SkillMessage, _session: SkillSession): boolean {
      const token = leadingSlashToken(message.text);
      if (token !== null) return token === SKILL_BUILDER_SLUG;
      const lower = message.text.toLowerCase();
      return BUILDER_INTENT_KEYWORDS.some((kw) => lower.includes(kw));
    },

    async run(args: SkillRunArgs): Promise<SkillDraft> {
      // (1) A usable description is required BEFORE any provider call.
      const request = stripLeadingSlashToken(args.message.text);
      if (request.length < MIN_REQUEST_LENGTH) return abstainDraft(ABSTAIN_NO_DESCRIPTION);

      // (2) One bounded provider call drafts the recipe. A provider failure is
      // an abstain here (there is no honest deterministic recipe to invent).
      const prompt = buildSkillBuilderPrompt(request);
      let replyText = '';
      try {
        const response = await args.provider.generate({
          model: modelForTier(SKILL_BUILDER_CONTRACT.tier, env),
          system: prompt.system,
          messages: [{ role: 'user', content: prompt.user }],
          maxTokens: SKILL_BUILDER_MAX_TOKENS,
          jsonMode: true,
        });
        replyText = response.errorCode ? '' : response.text;
      } catch (_err) {
        replyText = '';
      }

      // (3) STRICT validation through the shared parser; unshapeable abstains.
      const recipe = parseDraftedRecipe(replyText);
      if (!recipe) return abstainDraft(ABSTAIN_UNSHAPEABLE);

      // (4) Slug collisions abstain rather than shadow (built-ins win; org
      // slugs are first-come). `slugExists` fails CLOSED (true on doubt).
      const builtIn = BUILT_IN_SKILL_RECIPES.some((b) => b.slug === recipe.slug);
      const taken = builtIn || (await port.slugExists(args.message.nonprofitId, recipe.slug));
      if (taken) {
        return abstainDraft(
          `A skill already answers to /${recipe.slug}. Describe what makes this one ` +
            'different, or name it differently, and I will draft it again.',
        );
      }

      // (5) Stage: the draft recipe rides draftAction; the loop writes nothing.
      return {
        text: renderStagedRecipeText(recipe),
        reasoningSummary: null,
        citations: [],
        assertedClaims: [],
        taskActions: [],
        draftAction: {
          kind: SKILL_BUILDER_ACTION_KIND,
          slug: recipe.slug,
          title: recipe.title,
          recipe: recipe as unknown as Record<string, unknown>,
        },
        abstained: null,
      };
    },

    // The single audited write, reached ONLY from the entrypoint's approved
    // commit action (the loop stages commits_on_approve skills and never
    // calls this). Re-validates the staged recipe before inserting.
    async commit(draft: SkillDraft, session: SkillSession): Promise<SkillCommit> {
      const staged = draft.draftAction ?? {};
      const recipe = parsePhilSkillRecipe(staged.recipe, 'org');
      if (!recipe) {
        return {
          text: 'That skill draft is no longer valid, so nothing was created.',
          citations: [],
          taskActions: [],
          draftAction: null,
        };
      }
      const result = await port.insertOrgSkill({ nonprofitId: session.nonprofitId, recipe });
      const text = result.inserted
        ? `Your new skill is live: type /${recipe.slug} in the composer to use it.`
        : result.alreadyExists
          ? `A skill already answers to /${recipe.slug}, so nothing was created.`
          : 'I could not create that skill right now. Please try again.';
      return {
        text,
        citations: [],
        taskActions: [],
        draftAction: {
          kind: SKILL_BUILDER_ACTION_KIND,
          slug: recipe.slug,
          created: result.inserted,
        },
      };
    },
  };
}
