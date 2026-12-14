/**
 * Phil built-in recipe catalog (Edge / Deno runtime).
 *
 * The first wave of nonprofit-function skills, expressed as recipes (pure
 * data) and run by the shared `createRecipeSkill` factory. Each recipe's
 * contract is HONEST about what it cites and when it declines:
 *
 *   - /thank-you-letter : donor acknowledgment. Letter prose is non-factual;
 *     any org-impact line must cite. Works even on an empty workspace.
 *   - /appeal-letter    : a fundraising appeal LETTER (the multiword contexts
 *     keep the broader "draft a campaign/appeal" phrasing routed to
 *     campaign_draft, which owns the campaign object).
 *   - /impact-story     : a supporter-facing story built FROM cited outcomes;
 *     requires grounding (no data, no story, by design).
 *   - /progress-report  : a funder progress report; requires grounding and
 *     stands down on new-application phrasing (grant_draft owns that).
 *   - /board-agenda     : a board meeting agenda; structure is non-factual,
 *     org updates cite when present.
 *
 * Deliberately DEFERRED (per the skills-program plan): press releases and
 * gift-receipt language, pending compliance review; anything that writes.
 *
 * Every literal below passes `parsePhilSkillRecipe` (asserted in tests), so
 * the catalog can never drift from the org-skill validator. Pure data. No
 * `any`. No em dashes.
 */

import type { PhilSkillRecipe } from './recipe.io.ts';

/** Shared drafting verbs for the keyword route. */
const DRAFT_VERBS = ['write', 'draft', 'create', 'compose', 'prepare', 'put together'];

/** The built-in wave, in registration order. Slugs are the composer `/ids`. */
export const BUILT_IN_SKILL_RECIPES: readonly PhilSkillRecipe[] = [
  {
    slug: 'thank-you-letter',
    workspace: 'donors',
    title: 'Thank-you letter',
    description: 'Write a warm donor thank-you letter, citing impact only from your data',
    version: '1.0.0',
    tier: 'balanced',
    intentVerbs: DRAFT_VERBS,
    intentContexts: [
      'thank you letter',
      'thank-you letter',
      'thank you note',
      'acknowledgment letter',
    ],
    standDownWhen: ['grant'],
    sources: ['ledger', 'programs', 'outcomes'],
    instructions:
      'Write a warm, personal donor thank-you letter from this nonprofit. Open by thanking ' +
      'the supporter named in the request (or "Dear friend" when unnamed), connect their gift ' +
      'to the mission, and close with a genuine sign-off from the organization. Keep it under ' +
      '250 words. Do not mention a specific gift amount unless the request states it, and ' +
      'never invent one.',
    outline: [],
    tone: 'warm, personal, specific, never grandiose',
    requiresGrounding: false,
    declineWhen: ['the request asks for a tax receipt or gift-substantiation language'],
    origin: 'built_in',
  },
  {
    slug: 'appeal-letter',
    workspace: 'donors',
    title: 'Fundraising appeal letter',
    description: 'Draft a direct fundraising appeal letter grounded in your cited work',
    version: '1.0.0',
    tier: 'strong',
    intentVerbs: DRAFT_VERBS,
    intentContexts: ['appeal letter', 'appeal email', 'year-end appeal', 'fundraising letter'],
    standDownWhen: ['grant', 'campaign page'],
    sources: ['ledger', 'programs', 'outcomes', 'chunks'],
    instructions:
      'Write a direct fundraising appeal letter for this nonprofit: a hook, why the work ' +
      'matters now, what a gift makes possible, and one clear ask. State the ask plainly ' +
      'without inventing a dollar target unless the request names one. Keep it under 350 words.',
    outline: ['Hook', 'The need', 'What your gift does', 'The ask'],
    tone: 'urgent but honest, first person plural',
    requiresGrounding: false,
    declineWhen: ['the request is about a campaign page or online campaign object'],
    origin: 'built_in',
  },
  {
    slug: 'impact-story',
    workspace: 'donors',
    title: 'Impact story',
    description: 'Turn your cited outcomes into a short supporter-facing impact story',
    version: '1.0.0',
    tier: 'strong',
    intentVerbs: [...DRAFT_VERBS, 'tell'],
    intentContexts: ['impact story', 'success story', 'story of our impact'],
    standDownWhen: ['grant'],
    sources: ['ledger', 'programs', 'outcomes', 'chunks'],
    instructions:
      'Write a short supporter-facing impact story for this nonprofit. Every concrete ' +
      'result, number, or program claim belongs on the impact surface with its citation; ' +
      'the narrative frame carries no invented people, quotes, or anecdotes. Keep it under ' +
      '300 words.',
    outline: [],
    tone: 'concrete and human, no hype',
    requiresGrounding: true,
    declineWhen: ['the workspace has no cited outcomes or program data to build the story from'],
    origin: 'built_in',
  },
  {
    // Slug deliberately avoids grant-context vocabulary: the earlier-registered
    // grant_draft predicate fires on a draft verb + any 'grant'/'funder'
    // substring, and a '/grant-report' token would hand it every such turn.
    slug: 'progress-report',
    workspace: 'grants',
    title: 'Grant progress report',
    description: 'Draft a funder progress report from your cited programs and outcomes',
    version: '1.0.0',
    tier: 'strong',
    intentVerbs: DRAFT_VERBS,
    intentContexts: ['grant report', 'progress report', 'report to our funder', 'funder report'],
    // grant_draft / grant_submit own new-application phrasing; this recipe only
    // reports on work already done.
    standDownWhen: ['grant application', 'apply for', 'new grant', 'proposal'],
    sources: ['ledger', 'programs', 'outcomes'],
    instructions:
      'Draft a grant progress report to a funder: what the funded work set out to do, what ' +
      'has happened, and what comes next. Every accomplishment or metric belongs on the ' +
      'impact surface with its citation; do not project results that are not in the data. ' +
      'Where the report needs a figure the data does not hold, write [TO CONFIRM] instead.',
    outline: ['Summary', 'Progress against goals', 'Challenges', 'Next period'],
    tone: 'plain, accountable, specific',
    requiresGrounding: true,
    declineWhen: [
      'the workspace has no cited program or outcome data to report on',
      'the request is a new grant application rather than a report',
    ],
    origin: 'built_in',
  },
  {
    slug: 'board-agenda',
    workspace: 'team',
    title: 'Board meeting agenda',
    description: 'Prepare a board meeting agenda, folding in cited org updates where they exist',
    version: '1.0.0',
    tier: 'balanced',
    intentVerbs: [...DRAFT_VERBS, 'plan'],
    intentContexts: ['board agenda', 'board meeting agenda', 'agenda for the board'],
    standDownWhen: ['grant'],
    sources: ['ledger', 'programs', 'outcomes'],
    instructions:
      'Prepare a one-page board meeting agenda for this nonprofit: call to order, approvals, ' +
      'an organizational update, program highlights, finance placeholder, and new business. ' +
      'The organizational update draws only on cited data; the finance section is a labeled ' +
      'placeholder for the treasurer, never a number you produce.',
    outline: [
      'Call to order',
      'Approval of minutes',
      'Organizational update',
      'Program highlights',
      'Finance (treasurer)',
      'New business',
    ],
    tone: 'crisp and procedural',
    requiresGrounding: false,
    declineWhen: ['the request asks for financial figures (the treasurer owns those)'],
    origin: 'built_in',
  },
];
