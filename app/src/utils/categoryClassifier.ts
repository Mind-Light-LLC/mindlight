/**
 * Semantic Category Classifier for Nonprofits
 * Uses keyword matching to intelligently assign categories based on organization name and description
 */

const CATEGORY_KEYWORDS = {
  Education: [
    'school',
    'education',
    'learning',
    'literacy',
    'tutoring',
    'scholarship',
    'academy',
    'university',
    'college',
    'student',
    'teacher',
    'classroom',
  ],
  'Health & Wellness': [
    'health',
    'medical',
    'hospital',
    'clinic',
    'wellness',
    'mental health',
    'healthcare',
    'therapy',
    'counseling',
    'disease',
    'cancer',
    'aids',
    'hiv',
    'alzheimer',
    'disability',
    'rehabilitation',
  ],
  'Youth Mentorship': [
    'youth',
    'boys and girls',
    'mentorship',
    'mentor',
    'teen',
    'adolescent',
    'young people',
    'kids',
    'children',
    'child development',
  ],
  'Senior Services': ['senior', 'elderly', 'aging', 'retirement', 'elder care', 'geriatric'],
  Environment: [
    'environment',
    'conservation',
    'sustainability',
    'climate',
    'green',
    'ecology',
    'wildlife',
    'ocean',
    'forest',
    'recycling',
    'renewable',
  ],
  'Animal Welfare': [
    'animal',
    'pet',
    'rescue',
    'shelter',
    'wildlife',
    'veterinary',
    'spca',
    'humane society',
    'dog',
    'cat',
  ],
  'Arts & Culture': [
    'arts',
    'culture',
    'music',
    'theater',
    'museum',
    'gallery',
    'dance',
    'performance',
    'creative',
    'artist',
    'cultural',
  ],
  International: [
    'international',
    'global',
    'world',
    'refugee',
    'immigrant',
    'migration',
    'developing countries',
    'humanitarian',
  ],
  'Community Engagement': [
    'community',
    'neighborhood',
    'civic',
    'volunteer',
    'engagement',
    'grassroots',
    'local development',
    'empowerment',
  ],
  'Community Services': [
    'homeless',
    'housing',
    'shelter',
    'food bank',
    'hunger',
    'poverty',
    'social services',
    'family services',
    'emergency',
    'crisis',
    'advocacy',
    'legal aid',
    'justice',
    'rights',
    'foundation',
    'united way',
    'wish',
  ],
};

/**
 * Determines the best-fit category for a nonprofit based on semantic analysis
 * @param {string} name - Organization name
 * @param {string} description - Organization description (optional)
 * @param {string} mission - Organization mission statement (optional)
 * @returns {string} - Best matching category
 */
export function detectCategory(name = '', description = '', mission = '') {
  // Combine all text and normalize
  const combinedText = `${name} ${description} ${mission}`.toLowerCase();

  // Score each category
  const scores: Record<string, number> = {};

  for (const [category, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
    let score = 0;

    for (const keyword of keywords) {
      // Count occurrences of each keyword
      const regex = new RegExp(keyword, 'gi');
      const matches = combinedText.match(regex);
      if (matches) {
        score += matches.length;

        // Bonus points if keyword appears in the name
        if (name.toLowerCase().includes(keyword)) {
          score += 2;
        }
      }
    }

    scores[category] = score;
  }

  // Find category with highest score
  let bestCategory = 'Community Services'; // Default fallback
  let highestScore = 0;

  for (const [category, score] of Object.entries(scores)) {
    if (score > highestScore) {
      highestScore = score;
      bestCategory = category;
    }
  }

  return bestCategory;
}

/**
 * Get all available categories
 * @returns {string[]} - Array of category names
 */
export function getCategories() {
  return Object.keys(CATEGORY_KEYWORDS);
}

/**
 * Validate if a category is valid
 * @param {string} category - Category to validate
 * @returns {boolean} - True if valid
 */
export function isValidCategory(category) {
  return Object.keys(CATEGORY_KEYWORDS).includes(category);
}
