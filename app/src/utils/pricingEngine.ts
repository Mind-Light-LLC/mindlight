/**
 * ═══════════════════════════════════════════════════════════════════════════
 * MIND LIGHT VIDEO — Pricing Engine
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Configurable pricing logic for video production quotes.
 * All rates are easily adjustable in the BASE_RATES and ADD_ONS objects.
 */

// ── Base Rates (adjust these to match your actual pricing) ──────────────
const BASE_RATES = {
  // Per video type base cost
  types: {
    documentary: 1500,
    brand_film: 1200,
    event: 800,
    social: 500,
  },

  // Per shoot day
  shootDay: 800,

  // Per interview subject
  interviewSubject: 150,

  // Per additional location beyond 1
  additionalLocation: 250,

  // Duration multipliers (applied to type base)
  durationMultiplier: {
    '1-2min': 1.0,
    '3-5min': 1.3,
    '5-10min': 1.6,
    '10+min': 2.0,
  },

  // Post-production base
  postProduction: {
    editing: 600,
    colorGrade: 250,
    soundMix: 150,
  },

  // Deliverables
  deliverables: {
    longForm: 0, // included in base
    socialCut: 150, // per additional social cut
  },
};

// ── Add-Ons with excess costs ───────────────────────────────────────────
const ADD_ONS = {
  aerial_drone: {
    label: 'Aerial / Drone Footage',
    description: 'FAA-certified pilot, 4K aerial cinematography',
    cost: 400,
    icon: '🚁',
  },
  teleprompter: {
    label: 'Teleprompter',
    description: 'Professional prompter with operator',
    cost: 150,
    icon: '📋',
  },
  hair_makeup: {
    label: 'Hair & Makeup',
    description: 'On-set stylist for talent',
    cost: 250,
    icon: '💄',
  },
  multi_camera: {
    label: 'Multi-Camera Setup',
    description: '2-3 camera angles for interviews/events',
    cost: 500,
    icon: '🎥',
  },
  same_day_edit: {
    label: 'Same-Day Edit',
    description: 'Highlight reel delivered day-of',
    cost: 600,
    icon: '⚡',
  },
  motion_graphics: {
    label: 'Motion Graphics',
    description: 'Animated titles, lower thirds, transitions',
    cost: 350,
    icon: '✨',
  },
  voice_over: {
    label: 'Professional Voice Over',
    description: 'Studio-recorded narration',
    cost: 250,
    icon: '🎙️',
  },
  music_licensing: {
    label: 'Premium Music Licensing',
    description: 'Licensed tracks for commercial use',
    cost: 150,
    icon: '🎵',
  },
};

/**
 * Generate an itemized quote based on client selections.
 *
 * @param {Object} params
 * @param {string} params.videoType - documentary | brand_film | event | social
 * @param {string} params.duration - 1-2min | 3-5min | 5-10min | 10+min
 * @param {number} params.shootDays - number of shoot days
 * @param {number} params.interviewCount - number of interview subjects
 * @param {number} params.locationCount - number of locations
 * @param {number} params.socialCuts - number of social media cuts
 * @param {string[]} params.addOns - array of add-on keys
 * @returns {Object} quote breakdown
 */
export function generateQuote(params) {
  const {
    videoType = 'documentary',
    duration = '3-5min',
    shootDays = 1,
    interviewCount = 1,
    locationCount = 1,
    socialCuts = 0,
    addOns = [],
  } = params;

  const lineItems = [];

  // 1. Pre-Production
  const typeBase = BASE_RATES.types[videoType] || BASE_RATES.types.documentary;
  const durationMult = BASE_RATES.durationMultiplier[duration] || 1.0;
  const preProductionCost = Math.round(typeBase * 0.3 * durationMult);
  lineItems.push({
    category: 'Pre-Production',
    description: 'Story development, scripting, location scouting',
    cost: preProductionCost,
  });

  // 2. Production
  const shootCost = shootDays * BASE_RATES.shootDay;
  const interviewCost = interviewCount > 0 ? interviewCount * BASE_RATES.interviewSubject : 0;
  const locationCost = locationCount > 1 ? (locationCount - 1) * BASE_RATES.additionalLocation : 0;
  const productionCost = shootCost + interviewCost + locationCost;

  const productionDetails = [`${shootDays} shoot day${shootDays > 1 ? 's' : ''}`];
  if (interviewCount > 0)
    productionDetails.push(`${interviewCount} interview${interviewCount > 1 ? 's' : ''}`);
  if (locationCount > 1) productionDetails.push(`${locationCount} locations`);
  productionDetails.push('Director + DP + Audio');

  lineItems.push({
    category: 'Production',
    description: productionDetails.join(', '),
    cost: productionCost,
  });

  // 3. Post-Production
  const postCost = Math.round(
    (BASE_RATES.postProduction.editing +
      BASE_RATES.postProduction.colorGrade +
      BASE_RATES.postProduction.soundMix) *
      durationMult,
  );
  lineItems.push({
    category: 'Post-Production',
    description: 'Editing, color grade, sound mix',
    cost: postCost,
  });

  // 4. Deliverables
  const deliverableCost = socialCuts > 0 ? socialCuts * BASE_RATES.deliverables.socialCut : 0;
  const deliverableDesc = ['1x Long Form'];
  if (socialCuts > 0) deliverableDesc.push(`${socialCuts}x Social Cut${socialCuts > 1 ? 's' : ''}`);

  if (deliverableCost > 0 || socialCuts === 0) {
    lineItems.push({
      category: 'Deliverables',
      description: deliverableDesc.join(', '),
      cost: deliverableCost,
    });
  }

  // 5. Add-Ons
  const addOnItems = [];
  let addOnTotal = 0;
  addOns.forEach((key) => {
    const addon = ADD_ONS[key];
    if (addon) {
      addOnItems.push({
        key,
        label: addon.label,
        description: addon.description,
        cost: addon.cost,
        icon: addon.icon,
      });
      addOnTotal += addon.cost;
    }
  });

  if (addOnItems.length > 0) {
    lineItems.push({
      category: 'Add-Ons',
      description: addOnItems.map((a) => a.label).join(', '),
      cost: addOnTotal,
      breakdown: addOnItems,
    });
  }

  // Total
  const subtotal = lineItems.reduce((sum, item) => sum + item.cost, 0);

  // Timeline estimation
  const baseWeeks = { '1-2min': 3, '3-5min': 5, '5-10min': 7, '10+min': 10 };
  const minWeeks = baseWeeks[duration] || 4;
  const maxWeeks = minWeeks + 2;
  const timeline = `${minWeeks}–${maxWeeks} weeks`;

  return {
    lineItems,
    addOnItems,
    subtotal,
    total: subtotal,
    timeline,
    videoType,
    duration,
  };
}

export { ADD_ONS, BASE_RATES };
