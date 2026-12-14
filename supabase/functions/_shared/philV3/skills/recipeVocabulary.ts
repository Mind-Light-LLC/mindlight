/** Grant vocabulary every recipe stands down on unless it explicitly owns it. */
export const RECIPE_GLOBAL_STAND_DOWN: readonly string[] = [
  'nofo',
  'rfp',
  'funding opportunity',
  'grant application',
];

/**
 * Vocabulary an ORG slug may not contain: the earlier-registered grant skills
 * match on a draft verb + any of these substrings, so a `/grant-…` org token
 * would have its turns stolen before the recipe could route. Rejecting the
 * slug at creation is honest; shipping a shadowed skill is not.
 */
export const RESERVED_SLUG_VOCABULARY: readonly string[] = [
  'grant',
  'nofo',
  'rfp',
  'application',
  'proposal',
  'funding',
  'funder',
  'opportunit',
];
