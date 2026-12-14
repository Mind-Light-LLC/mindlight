/**
 * Spatial layout pattern notes (for CLI designer / retriever tools)
 */

const SPATIAL_PATTERNS = [
  {
    id: 'pattern_mapbox_clearance',
    topic: 'Mapbox Controls',
    context: 'Floating elements in the bottom-right corner',
    constraint: "Must maintain a minimum 'right' offset of 80px to avoid the zoom/compass cluster.",
    rationale:
      'Mapbox injects its controls at a lower z-index but with high visual importance. Overlapping them breaks the core map navigation UX.',
  },
  {
    id: 'pattern_left_tab_stack',
    topic: 'Sidebar Toggles',
    context: 'Far-left side of the screen',
    constraint:
      'Fixed elements must be anchored to the Side-Tab baseline (Y=80) and stack vertically without overlap.',
    rationale:
      "Maintaining a clean vertical line flush with the left wall creates a 'Control Center' feel and prevents visual scatter.",
  },
  {
    id: 'pattern_branding_safety',
    topic: 'Branding Pill',
    context: 'Bottom center of the map',
    constraint: 'Keep a 50px vertical buffer above and below the glassmorphism footer.',
    rationale:
      "The branding footer is a 'Liquid Glass' element; placing items too close breaks the transparency/depth illusion.",
  },
  {
    id: 'pattern_mobile_clutter',
    topic: 'Mobile Viewports',
    context: 'Screen widths below 768px',
    constraint:
      'Floating buttons should shift to a center-bottom or top-right configuration if they interfere with the maps attribution.',
    rationale:
      "Mobile real estate is narrow; bottom-right icons often hide the critical 'Improve this map' link, causing legal compliance issues.",
  },
];

module.exports = SPATIAL_PATTERNS;
