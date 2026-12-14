/**
 * Client-side grant category inference.
 *
 * Used to fix grants that were ingested with category='other' before
 * the classifier was improved. Checks title, funder, description, and
 * focus_areas to determine the correct category.
 */

const CATEGORY_RULES = [
  {
    key: 'health',
    patterns: [
      /\bhealth\b/i,
      /\bmedical\b/i,
      /\bmental\s*health\b/i,
      /\bsubstance\b/i,
      /\bdisease\b/i,
      /\bwellness\b/i,
      /\bnih\b/i,
      /\bbiomedical\b/i,
      /\bclinical\b/i,
      /\bpatient\b/i,
      /\bhospital\b/i,
      /\bpharmaceutical\b/i,
      /\btherapeutic\b/i,
      /\bdiagnostic\b/i,
      /\bgenomic\b/i,
      /\bpublic\s*health\b/i,
      /\bhealthcare\b/i,
      /\bnursing\b/i,
      /\bvaccine\b/i,
      /\bpandemic\b/i,
      /\balzheimer/i,
      /\bdementia/i,
      /\bcancer\b/i,
      /\boncology\b/i,
      /national\s*institutes?\s*of\s*health/i,
    ],
  },
  {
    key: 'energy',
    patterns: [
      /\benergy\b/i,
      /\bnuclear\b/i,
      /\bradiation\b/i,
      /\breactor\b/i,
      /\bfossil\b/i,
      /\brenewable\b/i,
      /\bsolar\b/i,
      /\bwind\b/i,
      /\bgrid\b/i,
      /\belectricity\b/i,
      /\bpower\s*plant\b/i,
      /\bdepartment\s*of\s*energy\b/i,
      /\bnnsa\b/i,
      /\bfusion\b/i,
      /\bfission\b/i,
      /\bforensics?\b/i,
    ],
  },
  {
    key: 'education',
    patterns: [
      /\beducation\b/i,
      /\bschool\b/i,
      /\bstudent\b/i,
      /\blearning\b/i,
      /\bliteracy\b/i,
      /\bcurriculum\b/i,
      /\bteacher\b/i,
      /\bacademic\b/i,
    ],
  },
  {
    key: 'environment',
    patterns: [
      /\benvironment\b/i,
      /\bclimate\b/i,
      /\bconservation\b/i,
      /\bwater\b/i,
      /\bsustainability\b/i,
      /\becology\b/i,
      /\bpollution\b/i,
    ],
  },
  {
    key: 'arts',
    patterns: [
      /\barts?\b/i,
      /\bculture\b/i,
      /\bmuseum\b/i,
      /\bmusic\b/i,
      /\btheater\b/i,
      /\bhumanities\b/i,
      /\bcreative\b/i,
    ],
  },
  {
    key: 'community',
    patterns: [
      /\bcommunity\b/i,
      /\bneighborhood\b/i,
      /\bcivic\b/i,
      /\bhousing\b/i,
      /\beconomic\s*development\b/i,
    ],
  },
  {
    key: 'youth',
    patterns: [
      /\byouth\b/i,
      /\bchildren\b/i,
      /\bteen\b/i,
      /\byoung\s*people\b/i,
      /\bmentorship\b/i,
      /\bjuvenile\b/i,
    ],
  },
  {
    key: 'social_services',
    patterns: [
      /\bsocial\s*service/i,
      /\bhuman\s*service/i,
      /\bworkforce\b/i,
      /\bemployment\b/i,
      /\bfood\b/i,
      /\bhunger\b/i,
      /\bhomelessness\b/i,
      /\bdisability\b/i,
    ],
  },
  {
    key: 'stem',
    patterns: [
      /\bscience\b/i,
      /\btechnology\b/i,
      /\bresearch\b/i,
      /\bengineering\b/i,
      /\binnovation\b/i,
      /\bcomputing\b/i,
    ],
  },
];

/**
 * Infer the category of a grant from its metadata.
 * Returns the original category if it's already set and not 'other'.
 */
export function inferCategory(grant) {
  // If already properly categorized, keep it
  if (grant.category && grant.category !== 'other') {
    return grant.category;
  }

  // Build text to match against
  const text = [
    grant.title || '',
    grant.funder_name || '',
    grant.description || '',
    ...(grant.focus_areas || []),
  ].join(' ');

  for (const rule of CATEGORY_RULES) {
    if (rule.patterns.some((p) => p.test(text))) {
      return rule.key;
    }
  }

  return 'other';
}

/**
 * Category display config — emoji + label for each category key.
 */
export const CATEGORY_CONFIG = {
  health: { label: 'Health', emoji: '🏥', color: '#dc2626' },
  education: { label: 'Education', emoji: '📚', color: '#7c3aed' },
  environment: { label: 'Environment', emoji: '🌿', color: '#15803d' },
  energy: { label: 'Energy', emoji: '⚡', color: '#d97706' },
  stem: { label: 'STEM', emoji: '🔬', color: '#0369a1' },
  technology: { label: 'Technology', emoji: '💻', color: '#4338ca' },
  community: { label: 'Community', emoji: '🏘️', color: '#0d9488' },
  social_services: { label: 'Social Services', emoji: '🤝', color: '#be185d' },
  housing: { label: 'Housing', emoji: '🏠', color: '#92400e' },
  arts: { label: 'Arts & Culture', emoji: '🎨', color: '#c026d3' },
  youth: { label: 'Youth', emoji: '👦', color: '#ea580c' },
  other: { label: 'Other', emoji: '📋', color: '#6b7280' },
};
