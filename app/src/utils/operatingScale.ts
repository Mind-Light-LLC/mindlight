/**
 * OPERATING SCALE SYSTEM
 *
 * Classifies each nonprofit into one of 4 operating tiers:
 *   global   → works across multiple countries / worldwide
 *   national → US-wide or large multi-state footprint
 *   regional → multi-county / statewide
 *   local    → neighborhood / single city or county
 *
 * The scale determines:
 *   1. The minimum zoom level at which the marker appears on the map
 *   2. Priority weighting (local orgs bubble up when zoomed into a community)
 *   3. The faint glow color shown around the marker
 *   4. The badge label shown in the hover card
 */

// ─── Zoom Thresholds ──────────────────────────────────────────────────────────
// Marker becomes visible when viewState.zoom >= this threshold.
// Tuned for the default US national view (initial zoom 3.5).
import { classifyOperatingScale } from './operatingScaleClassifier';

export const SCALE_ZOOM_THRESHOLDS = {
  global: 1, // Always visible — even from space
  national: 3.5, // Visible from US national view
  regional: 5.5, // Visible at state-level zoom
  local: 7.5, // Visible at metro / city zoom
};

// ─── Scale Metadata ───────────────────────────────────────────────────────────
export const SCALE_META = {
  global: {
    label: 'Global Impact',
    shortLabel: 'Global',
    glowColor: 'rgba(212, 175, 55, 0.55)', // Gold — distinguished tier
    glowSize: '0 0 18px 4px',
    priorityBoost: 0, // Global orgs don't need an extra local boost
  },
  national: {
    label: 'National Reach',
    shortLabel: 'National',
    glowColor: 'rgba(100, 160, 255, 0.45)', // Soft blue
    glowSize: '0 0 14px 3px',
    priorityBoost: 0,
  },
  regional: {
    label: 'Regional',
    shortLabel: 'Regional',
    glowColor: 'rgba(90, 200, 160, 0.40)', // Teal-green
    glowSize: '0 0 12px 2px',
    priorityBoost: 10, // Slight boost when visible
  },
  local: {
    label: 'Local Community',
    shortLabel: 'Local',
    glowColor: 'rgba(130, 220, 120, 0.50)', // Bright green — community heroes
    glowSize: '0 0 16px 4px',
    priorityBoost: 30, // Strong boost — prioritize local orgs in their community
  },
};

/**
 * Infer operating scale from nonprofit data.
 *
 * Delegates to `classifyOperatingScale`, which replaced the keyword scan that used
 * to live here. That scan matched bare substrings across name + description + issue
 * + solution + mission + tagline and promoted on any hit, so WORLD WAR II became
 * global and an "International School" became global. See operatingScaleClassifier.ts
 * for the ladder and the ceilings.
 *
 * An explicit `operating_scale` column still wins: it is either a curated value or
 * one the importer already wrote with a recorded rationale.
 *
 * @param {Object} nonprofit - Full nonprofit record
 * @returns {'global' | 'national' | 'regional' | 'local'}
 */
export function inferOperatingScale(nonprofit) {
  if (!nonprofit) return 'local';

  const explicit = (nonprofit.operating_scale || '').toLowerCase().trim();
  if (explicit === 'global' || explicit === 'international') return 'global';
  if (explicit === 'national') return 'national';
  if (explicit === 'regional' || explicit === 'state') return 'regional';
  if (explicit === 'local') return 'local';

  return classifyOperatingScale({
    name: nonprofit.name,
    city: nonprofit.city,
    nteeCode: nonprofit.ntee_code,
    affiliationCode: nonprofit.affiliation_code,
    groupExemptionNumber: nonprofit.group_exemption_number,
    serviceArea: nonprofit.service_area,
    revenue:
      typeof nonprofit.annual_revenue === 'number'
        ? nonprofit.annual_revenue
        : typeof nonprofit.revenue === 'number'
          ? nonprofit.revenue
          : null,
  }).scale;
}

/**
 * Returns true if the nonprofit should be rendered at the given zoom level.
 *
 * @param {Object} nonprofit
 * @param {number} zoom - Current map zoom level
 * @returns {boolean}
 */
export function isVisibleAtZoom(nonprofit, zoom) {
  const scale = inferOperatingScale(nonprofit);
  return zoom >= SCALE_ZOOM_THRESHOLDS[scale];
}

/**
 * Returns an operating-scale priority score modifier (map discovery ranking)
 * relative to the current zoom level.
 *
 * When zoomed into a community (zoom >= 7.5), local orgs receive a large
 * priority boost so they surface before national/global orgs in that area.
 *
 * @param {Object} nonprofit
 * @param {number} zoom
 * @returns {number} Priority boost (0–30)
 */
export function getScalePriorityBoost(nonprofit, zoom) {
  const scale = inferOperatingScale(nonprofit);
  const meta = SCALE_META[scale];
  // Only apply the boost when we're at the right zoom level for that scale
  if (zoom >= SCALE_ZOOM_THRESHOLDS[scale]) {
    return meta.priorityBoost;
  }
  return 0;
}

/**
 * Returns the box-shadow CSS string for the scale glow effect.
 * Applied as an addition to the marker's existing shadow.
 *
 * @param {Object} nonprofit
 * @returns {string} CSS box-shadow value
 */
export function getScaleGlow(nonprofit) {
  const scale = inferOperatingScale(nonprofit);
  const { glowColor, glowSize } = SCALE_META[scale];
  return `${glowSize} ${glowColor}`;
}
