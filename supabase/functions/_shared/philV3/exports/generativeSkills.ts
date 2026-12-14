/**
 * Phil public surface: generative skills (card and surface builders, campaign developer,
 * recipe skills with draft hygiene, and the skill builder). Split out of `../mod.ts`, which
 * re-exports it in place; the lists and comments are verbatim and the module specifiers only
 * gained a `../`.
 */

// Card developer (read-only generative card producer; the native card framework).
// Registered BEFORE assist, AFTER the grant / mission / strategize skills.
export { createBuildCardSkill, type CreateBuildCardSkillOptions } from '../skills/buildCard.ts';
export {
  createBuildSurfaceSkill,
  type CreateBuildSurfaceSkillOptions,
  type SurfaceFactsPort,
} from '../skills/buildSurface.ts';
export {
  buildSurfacePrompt,
  matchesBuildSurfaceIntent,
  parseSurfaceProposal,
  surfaceCatalogPrompt,
  SURFACE_CATALOG_MIRROR,
  SURFACE_PROPOSAL_SCHEMA,
} from '../skills/buildSurface.io.ts';
export {
  buildCardPrompt,
  CARD_PROPOSAL_SCHEMA,
  deterministicFormProposal,
  matchesBuildCardIntent,
  parseCardProposals,
} from '../skills/buildCard.io.ts';
export {
  abstainOnNonCardRequest,
  BUILD_CARD_GOLDEN_CASES,
  type BuildCardGoldenCase,
  buildCardWithActions,
  buildFormCard,
} from '../skills/buildCardGoldenCases.ts';

// Campaign developer (read-only generative campaign producer; emits a PhilCard).
// Registered AFTER grant_search / strategize, BEFORE build_card + assist. read_only:
// the port has NO writeDraft, so a money path / publish / campaign-status change is
// structurally impossible; the campaign narrative cites or is stripped, abstain over fabricate.
export {
  createCampaignDraftSkill,
  type CreateCampaignDraftSkillOptions,
} from '../skills/campaignDraft.ts';
export {
  assembleCampaignSummary,
  buildCampaignCard,
  buildCampaignPrompt,
  buildCitedNarrative,
  CAMPAIGN_DRAFT_CAPS,
  deterministicCampaignDraft,
  hasCitableSource as hasCampaignCitableSource,
  indexCampaignCitations,
  matchesCampaignDraftIntent,
  parseCampaignReply,
  serializeCampaignPack,
} from '../skills/campaignDraft.io.ts';
export type {
  CampaignDraftInput,
  CampaignDraftPort,
  CampaignDraftSourcePack,
  CampaignFraming,
  CampaignPackEntry,
  CitedNarrative,
  ParsedCampaignReply,
} from '../skills/campaignDraft.io.ts';
// Only the case collection + the type are re-exported from the spine; the
// individual fixtures are imported directly from the golden-cases file by the
// Deno suite (mirroring how the grant_draft suite imports its fixtures), so the
// shared `abstainOnEmptyContext` name does not collide with the assist fixture.
export {
  CAMPAIGN_DRAFT_GOLDEN_CASES,
  type CampaignDraftGoldenCase,
} from '../skills/campaignDraftGoldenCases.ts';

// Recipe skills (skills expressed as pure data; ONE shared factory runs the
// built-in wave AND org-built skills through the same spine, so a recipe can
// never bypass the evidence gate). Registered AFTER donor_brief, BEFORE
// strategize / campaign_draft / build_card + assist: the recipes' multiword
// context phrases are strictly more specific than campaign_draft's single-word
// contexts, and a leading /slug token routes deterministically.
export { createRecipeSkill, type CreateRecipeSkillOptions } from '../skills/recipeSkill.ts';
export {
  assembleRecipeDocument,
  buildCitedImpact,
  buildRecipePrompt,
  deterministicRecipeReply,
  IMPACT_SPLICE_TOKEN,
  indexRecipePack,
  isLetterShapedRecipe,
  leadingSlashToken,
  matchesRecipeIntent,
  packHasCitableSource,
  parsePhilSkillRecipe,
  parseRecipeReply,
  RECIPE_BOUNDS,
  RECIPE_GLOBAL_STAND_DOWN,
  RECIPE_IMPACT_CLAIM,
  recipeContract,
  recipeSkillName,
  serializeRecipePack,
  stripLeadingSlashToken,
} from '../skills/recipe.io.ts';

// Draft hygiene (pure): generation-time placeholder / sign-off / leaked-heading /
// ungrounded-date discipline for letter and narrative drafts. The runtime twin
// of the offline email grader's shape checks (emailPolicy.mjs).
export {
  applyDraftHygiene,
  buildSignoff,
  draftCompletionNote,
  extractExplicitDates,
  fillIdentityPlaceholders,
  findBracketPlaceholders,
  findLeakedOutlineHeadings,
  hasSignoffLine,
  hygieneActionFields,
} from '../skills/draftHygiene.ts';
export type {
  DraftHygieneArgs,
  DraftHygieneResult,
  DraftIdentity,
  UnfillablePolicy,
} from '../skills/draftHygiene.ts';
export type {
  CitedImpact,
  ParsedRecipeReply,
  PhilSkillRecipe,
  RecipeGroundingPack,
  RecipeGroundingPort,
  RecipeOrigin,
  RecipePackEntry,
  RecipeSourceKind,
} from '../skills/recipe.io.ts';
export { BUILT_IN_SKILL_RECIPES } from '../skills/recipeCatalog.ts';

// Skill builder (commits_on_approve): "build me a skill" drafts a recipe,
// stages it on draftAction (kind `skill_builder`), and writes ONLY through the
// entrypoint's approved commit action into phil_org_skills.
export {
  buildSkillBuilderPrompt,
  createSkillBuilderSkill,
  type CreateSkillBuilderSkillOptions,
  parseDraftedRecipe,
  renderStagedRecipeText,
  SKILL_BUILDER_ACTION_KIND,
  SKILL_BUILDER_SLUG,
  type SkillBuilderPort,
} from '../skills/skillBuilder.ts';
