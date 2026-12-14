/**
 * @module features/overview
 *
 * Overview Feature Module - Public API
 * Main landing dashboard components still consumed by Home and Donors.
 */

// The standalone OverviewView was retired when Home absorbed the landing
// (2026-07); this module now hosts only the live FreePlatformOverviewBanner
// (HomeView) and DonorImporter (DonorsView).
export { default as FreePlatformOverviewBanner } from './components/FreePlatformOverviewBanner';
export { default as DonorImporter } from './components/DonorImporter';
